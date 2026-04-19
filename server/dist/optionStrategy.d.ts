export interface OptionStrategy {
    id: string;
    name: string;
    type: 'buy_write' | 'covered_call' | 'protective_put' | 'collar';
    stockCode: string;
    enabled: boolean;
    stockPosition: number;
    callStrikePercent: number;
    putStrikePercent: number;
    optionExpiryDays: number;
    maxPositionValue: number;
    stopLossPercent: number;
    rebalanceThreshold: number;
    executeTime: string;
    timezone: string;
    notifyOnTrade: boolean;
    notifyOnAlert: boolean;
    notifyChannels: string[];
}
export declare const DEFAULT_STRATEGIES: OptionStrategy[];
export declare class OptionStrategyEngine {
    private strategies;
    private positions;
    constructor();
    loadStrategies(): Promise<void>;
    getStrategies(): {
        id: string;
        name: string;
        type: "buy_write" | "covered_call" | "protective_put" | "collar";
        stockCode: string;
        enabled: boolean;
        position: any;
    }[];
    simulateExecution(strategyId: string): Promise<{
        strategy: string;
        stockPrice: number;
        shares: number;
        positionValue: number;
        callStrike: number;
        putStrike: number;
        callPremium: number;
        putPremium: number;
        expectedIncome: number;
    }>;
    private getStockPrice;
    private estimateOptionPremium;
    generateSignals(): Promise<void>;
    private checkExecutionConditions;
    private generateActionDescription;
}
export declare const optionEngine: OptionStrategyEngine;
//# sourceMappingURL=optionStrategy.d.ts.map