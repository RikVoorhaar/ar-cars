const ASSET = /\/assets\/[\w.-]+/g;
/** The files that this page was started with; their names change with every version. */
const own = new Set(document.documentElement.outerHTML.match(ASSET));

/** Whether the server has another version of the app than the one that is running. */
export async function isOutdated(): Promise<boolean> {
  const response = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`${response.status}`);
  return ((await response.text()).match(ASSET) ?? []).some((file) => !own.has(file));
}
