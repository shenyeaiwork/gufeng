export declare function calcMA(prices: number[], period: number): (number | null)[];
export declare function calcMACD(closes: number[], fast?: number, slow?: number, signal?: number): {
    dif: number[];
    dea: number[];
    macd: number[];
};
export declare function calcKDJ(highs: number[], lows: number[], closes: number[], n?: number): {
    k: (number | null)[];
    d: (number | null)[];
    j: (number | null)[];
};
export declare function calcRSI(closes: number[], period?: number): (number | null)[];
export declare function calcBoll(closes: number[], n?: number, k?: number): {
    upper: (number | null)[];
    mid: (number | null)[];
    lower: (number | null)[];
};
export declare function generateSignal(klines: {
    close: number;
    ma5?: number;
    ma10?: number;
    ma20?: number;
}[]): string[] | null;
//# sourceMappingURL=indicators.d.ts.map