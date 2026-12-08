export type SignInState =
  { status: "idle" } | { status: "refused"; email: string };

export const INITIAL_SIGN_IN_STATE: SignInState = { status: "idle" };
