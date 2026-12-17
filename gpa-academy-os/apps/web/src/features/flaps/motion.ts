/** Aceleración suave al inicio y al final: el colgajo arranca, vuela y se asienta, en vez de moverse a velocidad constante. */
export const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
