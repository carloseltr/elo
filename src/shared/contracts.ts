export type Role = "member" | "group_leader" | "editor" | "operator" | "admin";
export type Identity = { id: string; displayName: string; email?: string };
export type Membership = {
  userId: string;
  churchId: string;
  status: "pending" | "approved";
  roles: Role[];
  prayerTeam?: boolean;
};
export type Church = {
  id: string;
  name: string;
  city: string;
  description: string;
  initials: string;
};
export type WorshipItem = {
  id?: string;
  kind: "scripture" | "hymn";
  reference: string;
  text: string | null;
  sourceLabel: string;
  licenseStatus: "verified" | "reference_only";
};
export type WorshipState = {
  id: string;
  churchId: string;
  code: string;
  title: string;
  status: "live" | "ended";
  sequence: number;
  operatorId: string | null;
  current: WorshipItem | null;
};
export type PublishCommand = {
  expectedSequence: number;
  requestId: string;
  item: WorshipItem;
};
export type ApiError = { error: { code: string; message: string } };
export type Me = {
  user: Identity | null;
  memberships: Membership[];
  demoMode: boolean;
  /** Formas de entrada disponíveis neste servidor. */
  auth?: { email: boolean };
  platformAdmin?: boolean;
};
export type Content = {
  id: string;
  churchId: string;
  kind: string;
  title: string;
  body: string;
  status: "draft" | "published";
  author: string;
  reference?: string;
  date?: string;
  time?: string;
  location?: string;
  category?: string;
  leaderId?: string;
  days?: { title: string; body: string; reference: string }[];
  members?: string[];
  groupId?: string;
  createdAt: string;
};
export type PersonalItem = {
  itemId?: string;
  id: string;
  kind: string;
  title: string;
  body: string;
  reference?: string;
  createdAt: string;
  data?: Record<string, unknown>;
};
export type Prayer = {
  moderatedAt?: string | null;
  id: string;
  churchId: string;
  userId: string;
  body: string;
  status: "private" | "pending_publication" | "published";
  createdAt: string;
  author: string;
};
export type Member = Membership & { displayName: string };
