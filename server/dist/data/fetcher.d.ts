export declare function fetchMarketIndex(): Promise<any>;
export declare function fetchStockList(market?: 'sh' | 'sz' | 'bj'): Promise<any>;
export declare function fetchKline(code: string, market?: 'sh' | 'sz', days?: number): Promise<any>;
export declare function fetchNorthMoney(): Promise<{
    date: any;
    northIn: number;
    northOut: number;
    northNet: number;
} | null>;
export declare function fetchUpDownCount(): Promise<{
    upCount: number;
    downCount: number;
    limitUp: number;
    limitDown: number;
} | null>;
export declare function fetchFullMarketBrief(): Promise<{
    index: any;
    north: {
        date: any;
        northIn: number;
        northOut: number;
        northNet: number;
    } | null;
    updown: {
        upCount: number;
        downCount: number;
        limitUp: number;
        limitDown: number;
    } | null;
    timestamp: string;
}>;
//# sourceMappingURL=fetcher.d.ts.map