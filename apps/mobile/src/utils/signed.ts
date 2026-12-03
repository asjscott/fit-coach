// A number's sign as written before it, with a real minus: "−", "+", or nothing for zero
export const sign = (value: number) => (value < 0 ? "−" : value > 0 ? "+" : "");

// A signed number as it reads in the user's locale: "−1.5", "+0.8", "0"
export const signed = (value: number) => `${sign(value)}${Math.abs(value).toLocaleString()}`;
