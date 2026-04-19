declare function callPython(cmd: string): Promise<any>;
export declare function syncIndex(): Promise<any>;
export declare function syncStockKline(code: string, days?: number): Promise<number>;
export declare function syncHotStocks(): Promise<number>;
export declare function getRealtimeQuote(codes: string[]): Promise<any>;
export declare function runLongportSync(): Promise<void>;
export { callPython };
//# sourceMappingURL=longport_sync.d.ts.map