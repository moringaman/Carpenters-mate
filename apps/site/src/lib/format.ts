export const mm = (n: number) => `${Math.round(n * 10) / 10}`;
export const dims = (l: number, w: number, t: number) => `${mm(l)} × ${mm(w)} × ${mm(t)}`;
