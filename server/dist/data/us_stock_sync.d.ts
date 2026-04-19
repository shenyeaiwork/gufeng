export interface USQuote {
    symbol: string;
    name: string;
    industry: string;
    price: number | null;
    prev_close: number | null;
    open: number | null;
    high: number | null;
    low: number | null;
    volume: number;
    turnover: number;
    change_pct: number;
    trade_status: string | null;
    timestamp: string | null;
}
export interface USKline {
    symbol: string;
    date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    turnover: number;
}
export declare function syncUSStocks(): Promise<USQuote[]>;
export declare function syncUSKlines(symbol: string, days?: number): Promise<USKline[]>;
export declare function saveUSStocksToDB(quotes: USQuote[]): Promise<number>;
export declare function saveUSKlinesToDB(symbol: string, klines: USKline[]): Promise<number>;
export declare function runUSSync(): Promise<{
    quotes: number;
    klines: number;
}>;
//# sourceMappingURL=us_stock_sync.d.ts.map