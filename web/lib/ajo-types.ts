/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/ajo.json`.
 */
export type Ajo = {
  "address": "8hEEwkRbT9gb5rTbFpBGtDk9nAyHnsv84N5PP3LMvKwr",
  "metadata": {
    "name": "ajo",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Ajo: onchain rotating savings circles"
  },
  "instructions": [
    {
      "name": "claimRefund",
      "docs": [
        "After a dissolve, each member who paid into the unfinished round takes",
        "their own contribution back."
      ],
      "discriminator": [
        15,
        16,
        30,
        161,
        255,
        228,
        97,
        60
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "memberToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "member"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "contribute",
      "docs": [
        "Pay this round's contribution into the vault. Paying after the due time",
        "is allowed but recorded publicly as late."
      ],
      "discriminator": [
        82,
        33,
        68,
        131,
        32,
        0,
        205,
        95
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "memberToken",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "createCircle",
      "docs": [
        "Create a circle with `seats` open seats. Seat number is the payout turn",
        "and is fixed here, before anyone joins, so everyone can see the order",
        "they're signing up for. The creator takes seat 1. `names` holds an",
        "optional label per seat (the creator's is required); a member who claims",
        "an unnamed seat sets their own name when joining."
      ],
      "discriminator": [
        186,
        99,
        49,
        131,
        31,
        51,
        13,
        198
      ],
      "accounts": [
        {
          "name": "payer",
          "docs": [
            "Pays rent for the circle and vault. Can be a fee sponsor, so the creator needs no SOL."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "creator",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  105,
                  114,
                  99,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              },
              {
                "kind": "arg",
                "path": "circleId"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "circle"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "circleId",
          "type": "u64"
        },
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "contribution",
          "type": "u64"
        },
        {
          "name": "roundSecs",
          "type": "i64"
        },
        {
          "name": "seats",
          "type": "u8"
        },
        {
          "name": "names",
          "type": {
            "vec": "string"
          }
        }
      ]
    },
    {
      "name": "dissolve",
      "docs": [
        "If a round is still unfunded one full round-length after it was due,",
        "anyone can close the circle so nobody's money stays stuck."
      ],
      "discriminator": [
        208,
        79,
        179,
        217,
        241,
        36,
        144,
        240
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "joinCircle",
      "docs": [
        "Claim an open seat. Anyone with the invite link can take an empty seat;",
        "a wallet can only hold one seat. When the last seat is filled the circle",
        "starts and round 1 opens."
      ],
      "discriminator": [
        231,
        168,
        235,
        18,
        99,
        12,
        22,
        7
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "circle",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "seat",
          "type": "u8"
        },
        {
          "name": "name",
          "type": "string"
        }
      ]
    },
    {
      "name": "releasePayout",
      "docs": [
        "Release the pot to the member whose turn it is. Anyone can call this,",
        "but it only works once every member has paid for the round, and the",
        "destination is fixed by the payout order."
      ],
      "discriminator": [
        181,
        87,
        198,
        92,
        64,
        3,
        24,
        155
      ],
      "accounts": [
        {
          "name": "payer",
          "docs": [
            "Pays ATA rent for the recipient if needed. Anyone (or a fee sponsor) can push a funded round."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "circle",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "recipient"
        },
        {
          "name": "mint"
        },
        {
          "name": "recipientToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "recipient"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "circle",
      "discriminator": [
        27,
        59,
        8,
        117,
        62,
        199,
        222,
        252
      ]
    }
  ],
  "events": [
    {
      "name": "circleCreated",
      "discriminator": [
        210,
        110,
        215,
        179,
        247,
        145,
        243,
        135
      ]
    },
    {
      "name": "circleDissolved",
      "discriminator": [
        130,
        171,
        52,
        155,
        77,
        46,
        191,
        146
      ]
    },
    {
      "name": "contributed",
      "discriminator": [
        196,
        199,
        157,
        136,
        180,
        222,
        100,
        118
      ]
    },
    {
      "name": "payoutReleased",
      "discriminator": [
        245,
        195,
        37,
        2,
        200,
        70,
        126,
        210
      ]
    },
    {
      "name": "refunded",
      "discriminator": [
        35,
        103,
        149,
        246,
        196,
        123,
        221,
        99
      ]
    },
    {
      "name": "roundOpened",
      "discriminator": [
        99,
        173,
        228,
        72,
        142,
        57,
        109,
        178
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "badName",
      "msg": "Circle name must be 1 to 32 characters"
    },
    {
      "code": 6001,
      "name": "badAmount",
      "msg": "Contribution must be above zero"
    },
    {
      "code": 6002,
      "name": "badRoundLength",
      "msg": "Round length must be between 1 minute and 31 days"
    },
    {
      "code": 6003,
      "name": "badMemberCount",
      "msg": "A circle needs 2 to 10 members"
    },
    {
      "code": 6004,
      "name": "badMemberNames",
      "msg": "Each member needs a display name of 1 to 16 characters"
    },
    {
      "code": 6005,
      "name": "badSeat",
      "msg": "That seat doesn't exist"
    },
    {
      "code": 6006,
      "name": "seatTaken",
      "msg": "Someone already took that seat"
    },
    {
      "code": 6007,
      "name": "notMember",
      "msg": "This wallet is not a member of the circle"
    },
    {
      "code": 6008,
      "name": "notForming",
      "msg": "The circle is no longer taking members"
    },
    {
      "code": 6009,
      "name": "alreadyJoined",
      "msg": "This wallet already holds a seat in this circle"
    },
    {
      "code": 6010,
      "name": "notActive",
      "msg": "The circle is not active"
    },
    {
      "code": 6011,
      "name": "alreadyPaid",
      "msg": "This member has already paid for the current round"
    },
    {
      "code": 6012,
      "name": "roundNotFunded",
      "msg": "Not every member has paid for this round yet"
    },
    {
      "code": 6013,
      "name": "wrongRecipient",
      "msg": "That wallet is not next in the payout order"
    },
    {
      "code": 6014,
      "name": "roundIsFunded",
      "msg": "The round is fully funded, so it can be paid out instead"
    },
    {
      "code": 6015,
      "name": "graceNotOver",
      "msg": "The grace period after the due date has not passed"
    },
    {
      "code": 6016,
      "name": "notDissolved",
      "msg": "The circle has not been dissolved"
    },
    {
      "code": 6017,
      "name": "nothingToRefund",
      "msg": "Nothing to refund for this member"
    }
  ],
  "types": [
    {
      "name": "circle",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "circleId",
            "type": "u64"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "contribution",
            "docs": [
              "Per-member contribution per round, in mint base units."
            ],
            "type": "u64"
          },
          {
            "name": "roundSecs",
            "type": "i64"
          },
          {
            "name": "members",
            "docs": [
              "Payout order: members[r] receives the pot in round r."
            ],
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "names",
            "docs": [
              "Display name for each member, same order as `members`. Set by the creator."
            ],
            "type": {
              "vec": "string"
            }
          },
          {
            "name": "joinedMask",
            "type": "u16"
          },
          {
            "name": "paidMask",
            "type": "u16"
          },
          {
            "name": "lateCounts",
            "type": {
              "array": [
                "u8",
                10
              ]
            }
          },
          {
            "name": "currentRound",
            "type": "u8"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "circleStatus"
              }
            }
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "startedAt",
            "type": "i64"
          },
          {
            "name": "roundDue",
            "type": "i64"
          },
          {
            "name": "roundOpenedAt",
            "type": {
              "array": [
                "i64",
                10
              ]
            }
          },
          {
            "name": "totalPaidOut",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "circleCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "members",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "circleDissolved",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "circleStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "forming"
          },
          {
            "name": "active"
          },
          {
            "name": "completed"
          },
          {
            "name": "dissolved"
          }
        ]
      }
    },
    {
      "name": "contributed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "late",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "payoutReleased",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "recipient",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "refunded",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "roundOpened",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "circle",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "due",
            "type": "i64"
          }
        ]
      }
    }
  ]
};
