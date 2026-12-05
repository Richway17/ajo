//! Ajo: a rotating savings circle (ajo / esusu / thrift) with no collector.
//!
//! A creator opens a circle with a fixed contribution and a number of seats;
//! seat number is payout order. Members claim seats from an invite link. Each round every
//! member pays into a vault owned by the circle's PDA. When the round is fully
//! funded, anyone can trigger the payout and the whole pot goes to the member
//! whose turn it is. No person, including the creator, can move funds anywhere
//! else.
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("8hEEwkRbT9gb5rTbFpBGtDk9nAyHnsv84N5PP3LMvKwr");

pub const MAX_MEMBERS: usize = 10;
pub const MAX_NAME_LEN: usize = 32;
pub const MAX_MEMBER_NAME_LEN: usize = 16;
/// Shortest round allowed (60 s) so demos and tests can run a full cycle.
pub const MIN_ROUND_SECS: i64 = 60;
pub const MAX_ROUND_SECS: i64 = 60 * 60 * 24 * 31;

#[program]
pub mod ajo {
    use super::*;

    /// Create a circle with `seats` open seats. Seat number is the payout turn
    /// and is fixed here, before anyone joins, so everyone can see the order
    /// they're signing up for. The creator takes seat 1. `names` holds an
    /// optional label per seat (the creator's is required); a member who claims
    /// an unnamed seat sets their own name when joining.
    pub fn create_circle(
        ctx: Context<CreateCircle>,
        circle_id: u64,
        name: String,
        contribution: u64,
        round_secs: i64,
        seats: u8,
        names: Vec<String>,
    ) -> Result<()> {
        require!(!name.trim().is_empty() && name.len() <= MAX_NAME_LEN, AjoError::BadName);
        require!(contribution > 0, AjoError::BadAmount);
        require!(
            (MIN_ROUND_SECS..=MAX_ROUND_SECS).contains(&round_secs),
            AjoError::BadRoundLength
        );
        let n = seats as usize;
        require!(n >= 2 && n <= MAX_MEMBERS, AjoError::BadMemberCount);
        require!(names.len() == n, AjoError::BadMemberNames);
        require!(!names[0].trim().is_empty(), AjoError::BadMemberNames);
        for nm in names.iter() {
            require!(nm.len() <= MAX_MEMBER_NAME_LEN, AjoError::BadMemberNames);
        }
        contribution.checked_mul(n as u64).ok_or(AjoError::BadAmount)?;

        let creator = ctx.accounts.creator.key();
        let now = Clock::get()?.unix_timestamp;
        let c = &mut ctx.accounts.circle;
        c.creator = creator;
        c.mint = ctx.accounts.mint.key();
        c.vault = ctx.accounts.vault.key();
        c.circle_id = circle_id;
        c.name = name;
        c.contribution = contribution;
        c.round_secs = round_secs;
        let mut members = vec![Pubkey::default(); n];
        members[0] = creator;
        c.members = members;
        c.names = names.into_iter().map(|x| x.trim().to_string()).collect();
        c.joined_mask = 1;
        c.paid_mask = 0;
        c.late_counts = [0; MAX_MEMBERS];
        c.current_round = 0;
        c.status = CircleStatus::Forming;
        c.created_at = now;
        c.started_at = 0;
        c.round_due = 0;
        c.round_opened_at = [0; MAX_MEMBERS];
        c.total_paid_out = 0;
        c.bump = ctx.bumps.circle;
        c.vault_bump = ctx.bumps.vault;
        emit!(CircleCreated { circle: c.key(), creator, members: seats });
        Ok(())
    }

    /// Claim an open seat. Anyone with the invite link can take an empty seat;
    /// a wallet can only hold one seat. When the last seat is filled the circle
    /// starts and round 1 opens.
    pub fn join_circle(ctx: Context<MemberAction>, seat: u8, name: String) -> Result<()> {
        let c = &mut ctx.accounts.circle;
        require!(c.status == CircleStatus::Forming, AjoError::NotForming);
        let member = ctx.accounts.member.key();
        let idx = seat as usize;
        require!(idx < c.members.len(), AjoError::BadSeat);
        require!(c.joined_mask & (1 << idx) == 0, AjoError::SeatTaken);
        require!(!c.members.contains(&member), AjoError::AlreadyJoined);
        if c.names[idx].is_empty() {
            let nm = name.trim();
            require!(!nm.is_empty() && nm.len() <= MAX_MEMBER_NAME_LEN, AjoError::BadMemberNames);
            c.names[idx] = nm.to_string();
        }
        c.members[idx] = member;
        c.joined_mask |= 1 << idx;
        if c.joined_mask == c.full_mask() {
            let now = Clock::get()?.unix_timestamp;
            c.status = CircleStatus::Active;
            c.started_at = now;
            c.round_opened_at[0] = now;
            c.round_due = now + c.round_secs;
            emit!(RoundOpened { circle: c.key(), round: 0, due: c.round_due });
        }
        Ok(())
    }

    /// Pay this round's contribution into the vault. Paying after the due time
    /// is allowed but recorded publicly as late.
    pub fn contribute(ctx: Context<Contribute>) -> Result<()> {
        let c = &ctx.accounts.circle;
        require!(c.status == CircleStatus::Active, AjoError::NotActive);
        let idx = c.member_index(&ctx.accounts.member.key())?;
        require!(c.paid_mask & (1 << idx) == 0, AjoError::AlreadyPaid);
        let amount = c.contribution;

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.member_token.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.member.to_account_info(),
                },
            ),
            amount,
        )?;

        let now = Clock::get()?.unix_timestamp;
        let c = &mut ctx.accounts.circle;
        let late = now > c.round_due;
        if late {
            c.late_counts[idx] = c.late_counts[idx].saturating_add(1);
        }
        c.paid_mask |= 1 << idx;
        emit!(Contributed {
            circle: c.key(),
            member: ctx.accounts.member.key(),
            round: c.current_round,
            amount,
            late,
        });
        Ok(())
    }

    /// Release the pot to the member whose turn it is. Anyone can call this,
    /// but it only works once every member has paid for the round, and the
    /// destination is fixed by the payout order.
    pub fn release_payout(ctx: Context<ReleasePayout>) -> Result<()> {
        let c = &ctx.accounts.circle;
        require!(c.status == CircleStatus::Active, AjoError::NotActive);
        require!(c.paid_mask == c.full_mask(), AjoError::RoundNotFunded);
        let recipient = c.members[c.current_round as usize];
        require_keys_eq!(ctx.accounts.recipient.key(), recipient, AjoError::WrongRecipient);
        let pot = c.contribution * c.members.len() as u64;

        let creator = c.creator;
        let id_bytes = c.circle_id.to_le_bytes();
        let seeds: &[&[u8]] = &[b"circle", creator.as_ref(), &id_bytes, &[c.bump]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.recipient_token.to_account_info(),
                    authority: ctx.accounts.circle.to_account_info(),
                },
                &[seeds],
            ),
            pot,
        )?;

        let now = Clock::get()?.unix_timestamp;
        let c = &mut ctx.accounts.circle;
        let round = c.current_round;
        c.total_paid_out += pot;
        c.paid_mask = 0;
        c.current_round += 1;
        emit!(PayoutReleased { circle: c.key(), round, recipient, amount: pot });
        if c.current_round as usize == c.members.len() {
            c.status = CircleStatus::Completed;
            c.round_due = 0;
        } else {
            let r = c.current_round as usize;
            c.round_opened_at[r] = now;
            c.round_due = now + c.round_secs;
            emit!(RoundOpened { circle: c.key(), round: c.current_round, due: c.round_due });
        }
        Ok(())
    }

    /// If a round is still unfunded one full round-length after it was due,
    /// anyone can close the circle so nobody's money stays stuck.
    pub fn dissolve(ctx: Context<Dissolve>) -> Result<()> {
        let c = &mut ctx.accounts.circle;
        require!(c.status == CircleStatus::Active, AjoError::NotActive);
        require!(c.paid_mask != c.full_mask(), AjoError::RoundIsFunded);
        let now = Clock::get()?.unix_timestamp;
        require!(now > c.round_due + c.round_secs, AjoError::GraceNotOver);
        c.status = CircleStatus::Dissolved;
        emit!(CircleDissolved { circle: c.key(), round: c.current_round });
        Ok(())
    }

    /// After a dissolve, each member who paid into the unfinished round takes
    /// their own contribution back.
    pub fn claim_refund(ctx: Context<ClaimRefund>) -> Result<()> {
        let c = &ctx.accounts.circle;
        require!(c.status == CircleStatus::Dissolved, AjoError::NotDissolved);
        let idx = c.member_index(&ctx.accounts.member.key())?;
        require!(c.paid_mask & (1 << idx) != 0, AjoError::NothingToRefund);
        let amount = c.contribution;
        let creator = c.creator;
        let id_bytes = c.circle_id.to_le_bytes();
        let seeds: &[&[u8]] = &[b"circle", creator.as_ref(), &id_bytes, &[c.bump]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.member_token.to_account_info(),
                    authority: ctx.accounts.circle.to_account_info(),
                },
                &[seeds],
            ),
            amount,
        )?;
        let c = &mut ctx.accounts.circle;
        c.paid_mask &= !(1 << idx);
        emit!(Refunded { circle: c.key(), member: ctx.accounts.member.key(), amount });
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(circle_id: u64)]
pub struct CreateCircle<'info> {
    /// Pays rent for the circle and vault. Can be a fee sponsor, so the creator needs no SOL.
    #[account(mut)]
    pub payer: Signer<'info>,
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = payer,
        space = 8 + Circle::INIT_SPACE,
        seeds = [b"circle", creator.key().as_ref(), &circle_id.to_le_bytes()],
        bump
    )]
    pub circle: Account<'info, Circle>,
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = payer,
        seeds = [b"vault", circle.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = circle
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MemberAction<'info> {
    pub member: Signer<'info>,
    #[account(mut)]
    pub circle: Account<'info, Circle>,
}

#[derive(Accounts)]
pub struct Contribute<'info> {
    pub member: Signer<'info>,
    #[account(mut)]
    pub circle: Account<'info, Circle>,
    #[account(mut, address = circle.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = circle.mint, token::authority = member)]
    pub member_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct ReleasePayout<'info> {
    /// Pays ATA rent for the recipient if needed. Anyone (or a fee sponsor) can push a funded round.
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub circle: Account<'info, Circle>,
    #[account(mut, address = circle.vault)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: checked against the payout order inside the instruction.
    pub recipient: UncheckedAccount<'info>,
    #[account(address = circle.mint)]
    pub mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = payer,
        associated_token::mint = mint,
        associated_token::authority = recipient
    )]
    pub recipient_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimRefund<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub member: Signer<'info>,
    #[account(mut)]
    pub circle: Account<'info, Circle>,
    #[account(mut, address = circle.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(address = circle.mint)]
    pub mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = payer,
        associated_token::mint = mint,
        associated_token::authority = member
    )]
    pub member_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Dissolve<'info> {
    pub caller: Signer<'info>,
    #[account(mut)]
    pub circle: Account<'info, Circle>,
}

#[account]
#[derive(InitSpace)]
pub struct Circle {
    pub creator: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub circle_id: u64,
    #[max_len(MAX_NAME_LEN)]
    pub name: String,
    /// Per-member contribution per round, in mint base units.
    pub contribution: u64,
    pub round_secs: i64,
    /// Payout order: members[r] receives the pot in round r.
    #[max_len(MAX_MEMBERS)]
    pub members: Vec<Pubkey>,
    /// Display name for each member, same order as `members`. Set by the creator.
    #[max_len(MAX_MEMBERS, MAX_MEMBER_NAME_LEN)]
    pub names: Vec<String>,
    pub joined_mask: u16,
    pub paid_mask: u16,
    pub late_counts: [u8; MAX_MEMBERS],
    pub current_round: u8,
    pub status: CircleStatus,
    pub created_at: i64,
    pub started_at: i64,
    pub round_due: i64,
    pub round_opened_at: [i64; MAX_MEMBERS],
    pub total_paid_out: u64,
    pub bump: u8,
    pub vault_bump: u8,
}

impl Circle {
    pub fn full_mask(&self) -> u16 {
        ((1u32 << self.members.len()) - 1) as u16
    }
    pub fn member_index(&self, key: &Pubkey) -> Result<usize> {
        self.members
            .iter()
            .position(|m| m == key && *key != Pubkey::default())
            .ok_or_else(|| error!(AjoError::NotMember))
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum CircleStatus {
    Forming,
    Active,
    Completed,
    Dissolved,
}

#[event]
pub struct CircleCreated { pub circle: Pubkey, pub creator: Pubkey, pub members: u8 }
#[event]
pub struct RoundOpened { pub circle: Pubkey, pub round: u8, pub due: i64 }
#[event]
pub struct Contributed { pub circle: Pubkey, pub member: Pubkey, pub round: u8, pub amount: u64, pub late: bool }
#[event]
pub struct PayoutReleased { pub circle: Pubkey, pub round: u8, pub recipient: Pubkey, pub amount: u64 }
#[event]
pub struct CircleDissolved { pub circle: Pubkey, pub round: u8 }
#[event]
pub struct Refunded { pub circle: Pubkey, pub member: Pubkey, pub amount: u64 }

#[error_code]
pub enum AjoError {
    #[msg("Circle name must be 1 to 32 characters")]
    BadName,
    #[msg("Contribution must be above zero")]
    BadAmount,
    #[msg("Round length must be between 1 minute and 31 days")]
    BadRoundLength,
    #[msg("A circle needs 2 to 10 members")]
    BadMemberCount,
    #[msg("Each member needs a display name of 1 to 16 characters")]
    BadMemberNames,
    #[msg("That seat doesn't exist")]
    BadSeat,
    #[msg("Someone already took that seat")]
    SeatTaken,
    #[msg("This wallet is not a member of the circle")]
    NotMember,
    #[msg("The circle is no longer taking members")]
    NotForming,
    #[msg("This wallet already holds a seat in this circle")]
    AlreadyJoined,
    #[msg("The circle is not active")]
    NotActive,
    #[msg("This member has already paid for the current round")]
    AlreadyPaid,
    #[msg("Not every member has paid for this round yet")]
    RoundNotFunded,
    #[msg("That wallet is not next in the payout order")]
    WrongRecipient,
    #[msg("The round is fully funded, so it can be paid out instead")]
    RoundIsFunded,
    #[msg("The grace period after the due date has not passed")]
    GraceNotOver,
    #[msg("The circle has not been dissolved")]
    NotDissolved,
    #[msg("Nothing to refund for this member")]
    NothingToRefund,
}
