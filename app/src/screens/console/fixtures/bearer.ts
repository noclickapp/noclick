// The bearer a fixture client sends with every call; the fixtures never read it. Not a secret. On its own, so a fixture
// that only needs it (Work's) loads none of the console's.
export const FIXTURE_BEARER = 'a-fixture-holds-no-key';
