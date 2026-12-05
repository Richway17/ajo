export const DEMO_NAMES = ["Tunde", "Ngozi"];
// Public info about the practice members, safe for the client.
export const DEMO_MEMBERS: { name: string; address: string }[] = [
  { name: DEMO_NAMES[0], address: process.env.NEXT_PUBLIC_DEMO_MEMBER_1 || "" },
  { name: DEMO_NAMES[1], address: process.env.NEXT_PUBLIC_DEMO_MEMBER_2 || "" },
].filter((d) => d.address);
