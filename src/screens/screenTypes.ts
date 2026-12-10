// 画面の元（tools/copy-screens.js が作る generated/〇〇.ts）の 形（カード251）
export interface IScreenSource { page: string; title: string; bodyClass: string; html: string; css: string[]; js: string[]; }
export interface IScreenModule { SCREEN: IScreenSource; FILES: Record<string, string>; }
