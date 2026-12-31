// Phones and tablets get controls and a layout of their own, see mobile/. A computer loads nothing of it, not even one with
// a touch screen. On Android, "Desktop site" in the menu of the browser brings the version for computers.

/** @param {{ userAgent?: string, maxTouchPoints?: number, userAgentData?: { mobile?: boolean } }} nav the navigator of the browser */
export function isMobile({ userAgent = '', maxTouchPoints = 0, userAgentData } = {}) {
  if (!maxTouchPoints) return false;
  if (userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return true;
  return maxTouchPoints > 1 && /Macintosh/.test(userAgent); // an iPad calls itself a Mac, but no Mac has a touch screen
}
