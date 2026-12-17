export const THEME_KEY = "surety-theme";
export const THEME_CHANGE = "surety-theme-change";

/** Applied before first paint so a stored choice never flashes the other theme. */
export const themeScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
