import { add as vadd } from '../geometry/math';
export const add = vadd;
/** Crédito 0..1 si el valor alcanza el umbral; proporcional por debajo. */
export const bandScoreSafe = (value: number, threshold: number): number => Math.max(0, Math.min(1, value / threshold));
