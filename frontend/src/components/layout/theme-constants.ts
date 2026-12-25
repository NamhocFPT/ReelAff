export const THEME_KEY = "reelaff.theme";

/** Chạy trong <head> trước khi vẽ trang để không bị nháy màu khi tải. */
export const THEME_INIT = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
