/**
 * Backend API base URL used when TrailSight runs on GitHub Pages
 * (https://m4dj.github.io/trailsight/).
 *
 * After publishing via AI Studio Publish, paste the published https:// URL
 * here (without trailing slash) or provide VITE_API_BASE_URL at build time.
 */
export const REMOTE_API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  "https://razgled.ai.studio";

export function getApiUrl(path: string): string {
  const isGitHubPages =
    typeof window !== "undefined" && window.location.hostname.endsWith(".github.io");
  if (isGitHubPages && REMOTE_API_BASE_URL) {
    return `${REMOTE_API_BASE_URL}${path}`;
  }
  return path;
}
