const KEY = "saaj.reloaded";

/**
 * The same for the moment before the site has started: one of its own files is missing, so nothing else can run.
 * It goes into the page as plain text (app/layout.tsx). The short wait gives an update time to reach everywhere.
 */
export const RELOAD_IF_FILES_ARE_MISSING = `addEventListener("error",function(e){var s=e.target;if(!s||s.tagName!=="SCRIPT"||s.src.indexOf("/_next/")<0)return;try{if(Date.now()-Number(sessionStorage.getItem("${KEY}")||0)<60000)return;sessionStorage.setItem("${KEY}",String(Date.now()))}catch(x){return}setTimeout(function(){location.reload()},1500)},true)`;

/**
 * Right after an update, an open page can ask for files that were just replaced. Loading it again fixes that, so do
 * it once by itself. Returns false when that was tried a moment ago: then it is a real problem, and people see a message.
 */
export function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
