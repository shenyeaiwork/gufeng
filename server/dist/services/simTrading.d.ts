/**
 * 模拟盘交易服务 v2
 * 支持10个标的（6个A股 + 4个美股）
 */
export declare const SIM_ACCOUNT_CONFIG: {
    CN: {
        name: string;
        initialCash: number;
        market: string;
    };
    US: {
        name: string;
        initialCash: number;
        market: string;
    };
};
/**
 * 初始化模拟账户
 */
export declare function initSimAccounts(): Promise<boolean>;
/**
 * 生成每日交易信号（全标的）
 */
export declare function generateDailySignals(): Promise<any[]>;
/**
 * 执行所有待处理信号
 */
export declare function executeAllPendingSignals(): Promise<{
    total: number;
    executed: number;
}>;
/**
 * 执行单个模拟交易
 */
export declare function executeSimTrade(signalId: string): Promise<{
    success: boolean;
    error: string;
} | {
    success: boolean;
    error?: undefined;
}>;
/**
 * 更新所有持仓价格
 */
export declare function updateAllPositionPrices(): Promise<void>;
/**
 * 获取模拟盘日报
 */
export declare function getSimDailyReport(): Promise<{
    date: string;
    time: string;
    accounts: never[];
    summary: {
        totalAsset: number;
        totalProfit: number;
        totalProfitPercent: number;
    };
}>;
/**
 * 一键运行模拟盘（初始化+生成信号+执行）
 */
export declare function runSimTrading(): Promise<{
    date: string;
    time: string;
    accounts: never[];
    summary: {
        totalAsset: number;
        totalProfit: number;
        totalProfitPercent: number;
    };
}>;
//# sourceMappingURL=simTrading.d.ts.map