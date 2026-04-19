"use strict";
/**
 * 模拟盘配置 - 总经理决策
 * 更新时间: 2026-03-20
 * 扩大标的池到50只，跟踪逻辑说明
 *
 * 跟踪逻辑：
 * 1. 每个市场维护一个候选池（50只）
 * 2. 每日根据策略信号生成交易信号
 * 3. 持仓上限：A股/美股/港股各10只
 * 4. 策略：趋势跟踪 + 网格交易 + 动量策略
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MOCK_PRICES = exports.US_STOCKS = exports.CN_STOCKS = exports.HK_STOCKS = void 0;
exports.getMockPrice = getMockPrice;
// 港股候选池 - 50只精选
exports.HK_STOCKS = [
    // 核心蓝筹 (10只)
    { code: '0700.HK', name: '腾讯', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.04 },
    { code: '0001.HK', name: '长和', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '0005.HK', name: '汇丰控股', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '0941.HK', name: '中国移动', strategy: 'ma_cross', allocation: 100000, maPeriod: [5, 20], stopLoss: 0.15 },
    { code: '0388.HK', name: '港交所', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '9988.HK', name: '阿里巴巴', strategy: 'ma_cross', allocation: 100000, maPeriod: [5, 20], stopLoss: 0.15 },
    { code: '1299.HK', name: '友邦保险', strategy: 'ma_cross', allocation: 80000, maPeriod: [5, 20], stopLoss: 0.12 },
    { code: '2318.HK', name: '中国平安', strategy: 'ma_cross', allocation: 80000, maPeriod: [5, 20], stopLoss: 0.12 },
    { code: '2888.HK', name: '新鸿基地产', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.03 },
    { code: '0011.HK', name: '恒生银行', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    // 成长股 (15只)
    { code: '3690.HK', name: '美团', strategy: 'trend_follow', allocation: 80000, stopLoss: 0.18 },
    { code: '1024.HK', name: '快手', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.20 },
    { code: '9618.HK', name: '京东集团', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.18 },
    { code: '9888.HK', name: '百度集团', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.18 },
    { code: '9999.HK', name: '网易', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.18 },
    { code: '6618.HK', name: '京东健康', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.20 },
    { code: '0669.HK', name: '创科实业', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.18 },
    { code: '2689.HK', name: '玖龙纸业', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.04 },
    { code: '6869.HK', name: '长实集团', strategy: 'blue_chip_grid', allocation: 50000, gridSpacing: 0.03 },
    { code: '0016.HK', name: '新鸿基地产', strategy: 'blue_chip_grid', allocation: 50000, gridSpacing: 0.03 },
    { code: '0027.HK', name: '银河娱乐', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.20 },
    { code: '1044.HK', name: '恒安国际', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    { code: '0960.HK', name: '龙湖集团', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.20 },
    { code: '1928.HK', name: '金沙中国', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.20 },
    { code: '0019.HK', name: '太古股份', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    // 新经济/科技 (10只)
    { code: '9922.HK', name: '小鹏汽车', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.25 },
    { code: '9866.HK', name: '蔚来', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.25 },
    { code: '2015.HK', name: '理想汽车', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.25 },
    { code: '0992.HK', name: '联想集团', strategy: 'ma_cross', allocation: 40000, maPeriod: [5, 20], stopLoss: 0.15 },
    { code: '0728.HK', name: '中国电信', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    { code: '0003.HK', name: '香港中华煤气', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    { code: '0958.HK', name: '华能国际', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    { code: '0857.HK', name: '中国石油', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.04 },
    { code: '0883.HK', name: '中国海洋石油', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.04 },
    { code: '3988.HK', name: '中国银行', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    // 高股息 (10只)
    { code: '1093.HK', name: '石药集团', strategy: 'dividend', allocation: 40000, stopLoss: 0.15 },
    { code: '1177.HK', name: '中国生物制药', strategy: 'dividend', allocation: 40000, stopLoss: 0.15 },
    { code: '0144.HK', name: '招商局港口', strategy: 'dividend', allocation: 30000, stopLoss: 0.15 },
    { code: '1038.HK', name: '长江基建', strategy: 'dividend', allocation: 40000, stopLoss: 0.12 },
    { code: '1070.HK', name: 'TCL电子', strategy: 'blue_chip_grid', allocation: 30000, gridSpacing: 0.04 },
    { code: '0836.HK', name: '华润电力', strategy: 'dividend', allocation: 40000, stopLoss: 0.15 },
    { code: '2118.HK', name: '天山股份', strategy: 'blue_chip_grid', allocation: 30000, gridSpacing: 0.04 },
    { code: '0366.HK', name: '中铁建设', strategy: 'blue_chip_grid', allocation: 30000, gridSpacing: 0.04 },
    { code: '0552.HK', name: '中国通信服务', strategy: 'dividend', allocation: 30000, stopLoss: 0.15 },
    { code: '2388.HK', name: '中国金融投资', strategy: 'blue_chip_grid', allocation: 30000, gridSpacing: 0.04 },
    { code: '0992.HK', name: '联想集团', strategy: 'ma_cross', allocation: 40000, maPeriod: [5, 20], stopLoss: 0.15 },
];
// A股候选池 - 50只
exports.CN_STOCKS = [
    // 核心蓝筹 (15只)
    { code: '600519.SH', name: '贵州茅台', strategy: 'blue_chip_grid', allocation: 200000, gridSpacing: 0.04 },
    { code: '600036.SH', name: '招商银行', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.03 },
    { code: '601318.SH', name: '中国平安', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.03 },
    { code: '600036.SH', name: '招商银行', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '601166.SH', name: '兴业银行', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '600030.SH', name: '中信证券', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '600900.SH', name: '长江电力', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.03 },
    { code: '601288.SH', name: '农业银行', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.02 },
    { code: '601398.SH', name: '工商银行', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.02 },
    { code: '601988.SH', name: '中国银行', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.02 },
    { code: '600028.SH', name: '中国石化', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.03 },
    { code: '601857.SH', name: '中国石油', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.03 },
    { code: '600050.SH', name: '中国联通', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    { code: '600276.SH', name: '恒瑞医药', strategy: 'trend_follow', allocation: 80000, stopLoss: 0.15 },
    { code: '600690.SH', name: '青岛海尔', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    // 成长股 (15只)
    { code: '300750.SZ', name: '宁德时代', strategy: 'trend_follow', allocation: 200000, stopLoss: 0.12 },
    { code: '002594.SZ', name: '比亚迪', strategy: 'trend_follow', allocation: 150000, stopLoss: 0.12 },
    { code: '000858.SZ', name: '五粮液', strategy: 'blue_chip_grid', allocation: 150000, gridSpacing: 0.04 },
    { code: '000333.SZ', name: '美的集团', strategy: 'blue_chip_grid', allocation: 100000, gridSpacing: 0.03 },
    { code: '000651.SZ', name: '格力电器', strategy: 'blue_chip_grid', allocation: 80000, gridSpacing: 0.03 },
    { code: '002415.SZ', name: '海康威视', strategy: 'trend_follow', allocation: 80000, stopLoss: 0.15 },
    { code: '300059.SZ', name: '东方财富', strategy: 'trend_follow', allocation: 80000, stopLoss: 0.18 },
    { code: '601012.SH', name: '隆基绿能', strategy: 'trend_follow', allocation: 80000, stopLoss: 0.18 },
    { code: '600438.SH', name: '通威股份', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.18 },
    { code: '002475.SZ', name: '立讯精密', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.15 },
    { code: '000001.SZ', name: '平安银行', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    { code: '600104.SH', name: '上汽集团', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    { code: '600031.SH', name: '三一重工', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.15 },
    { code: '600585.SH', name: '海螺水泥', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    { code: '002027.SZ', name: '分众传媒', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.18 },
    // 科技 (10只)
    { code: '600703.SH', name: '三安光电', strategy: 'trend_follow', allocation: 80000, stopLoss: 0.18 },
    { code: '002230.SZ', name: '科大讯飞', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.20 },
    { code: '688981.SH', name: '中芯国际', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.20 },
    { code: '300408.SZ', name: '三环集团', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.18 },
    { code: '002371.SZ', name: '北方华创', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.18 },
    { code: '688008.SH', name: '澜起科技', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.20 },
    { code: '688256.SH', name: '寒武纪', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.25 },
    { code: '300124.SZ', name: '汇川技术', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.15 },
    { code: '688396.SH', name: '华润微', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.18 },
    { code: '002049.SZ', name: '紫光国微', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.18 },
    // 医药 (10只)
    { code: '600276.SH', name: '恒瑞医药', strategy: 'trend_follow', allocation: 100000, stopLoss: 0.15 },
    { code: '000513.SZ', name: '丽珠集团', strategy: 'blue_chip_grid', allocation: 60000, gridSpacing: 0.03 },
    { code: '002007.SZ', name: '华兰生物', strategy: 'blue_chip_grid', allocation: 50000, gridSpacing: 0.03 },
    { code: '300142.SZ', name: '沃森生物', strategy: 'trend_follow', allocation: 50000, stopLoss: 0.20 },
    { code: '688185.SH', name: '康希诺', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.25 },
    { code: '603259.SH', name: '药明康德', strategy: 'trend_follow', allocation: 60000, stopLoss: 0.15 },
    { code: '600529.SH', name: '山东药玻', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.03 },
    { code: '000566.SZ', name: '海南海药', strategy: 'blue_chip_grid', allocation: 40000, gridSpacing: 0.04 },
    { code: '002422.SZ', name: '科伦药业', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.18 },
    { code: '300363.SZ', name: '光环新网', strategy: 'trend_follow', allocation: 40000, stopLoss: 0.18 },
];
// 美股候选池 - 30只
exports.US_STOCKS = [
    // 科技巨头 (10只)
    { code: 'NVDA.US', name: '英伟达', strategy: 'buy_write', allocation: 20000, callOTM: 0.02 },
    { code: 'AAPL.US', name: '苹果', strategy: 'buy_write', allocation: 15000, callOTM: 0.02 },
    { code: 'MSFT.US', name: '微软', strategy: 'buy_write', allocation: 15000, callOTM: 0.02 },
    { code: 'GOOGL.US', name: '谷歌', strategy: 'buy_write', allocation: 15000, callOTM: 0.02 },
    { code: 'AMZN.US', name: '亚马逊', strategy: 'buy_write', allocation: 12000, callOTM: 0.02 },
    { code: 'META.US', name: 'Meta', strategy: 'buy_write', allocation: 12000, callOTM: 0.02 },
    { code: 'TSLA.US', name: '特斯拉', strategy: 'covered_call', allocation: 8000, callOTM: 0.05 },
    { code: 'BRK.B.US', name: '伯克希尔', strategy: 'blue_chip_grid', allocation: 10000, gridSpacing: 0.03 },
    { code: 'JPM.US', name: '摩根大通', strategy: 'blue_chip_grid', allocation: 10000, gridSpacing: 0.03 },
    { code: 'V.US', name: 'Visa', strategy: 'blue_chip_grid', allocation: 10000, gridSpacing: 0.03 },
    // 成长股 (10只)
    { code: 'AMD.US', name: 'AMD', strategy: 'trend_follow', allocation: 8000, stopLoss: 0.20 },
    { code: 'AVGO.US', name: '博通', strategy: 'trend_follow', allocation: 8000, stopLoss: 0.15 },
    { code: 'NFLX.US', name: '奈飞', strategy: 'trend_follow', allocation: 8000, stopLoss: 0.18 },
    { code: 'CRM.US', name: 'Salesforce', strategy: 'trend_follow', allocation: 8000, stopLoss: 0.15 },
    { code: 'ORCL.US', name: '甲骨文', strategy: 'blue_chip_grid', allocation: 8000, gridSpacing: 0.03 },
    { code: 'ADBE.US', name: 'Adobe', strategy: 'trend_follow', allocation: 8000, stopLoss: 0.15 },
    { code: 'PYPL.US', name: 'PayPal', strategy: 'trend_follow', allocation: 6000, stopLoss: 0.20 },
    { code: 'SQ.US', name: 'Square', strategy: 'trend_follow', allocation: 6000, stopLoss: 0.22 },
    { code: 'SHOP.US', name: 'Shopify', strategy: 'trend_follow', allocation: 6000, stopLoss: 0.22 },
    { code: 'SNOW.US', name: 'Snowflake', strategy: 'trend_follow', allocation: 6000, stopLoss: 0.22 },
    // 防御/高股息 (10只)
    { code: 'JNJ.US', name: '强生', strategy: 'dividend', allocation: 8000, stopLoss: 0.12 },
    { code: 'UNH.US', name: '联合健康', strategy: 'dividend', allocation: 8000, stopLoss: 0.12 },
    { code: 'HD.US', name: '家得宝', strategy: 'blue_chip_grid', allocation: 8000, gridSpacing: 0.03 },
    { code: 'PG.US', name: '宝洁', strategy: 'dividend', allocation: 8000, stopLoss: 0.10 },
    { code: 'KO.US', name: '可口可乐', strategy: 'dividend', allocation: 8000, stopLoss: 0.10 },
    { code: 'PEP.US', name: '百事', strategy: 'dividend', allocation: 8000, stopLoss: 0.10 },
    { code: 'COST.US', name: '好市多', strategy: 'blue_chip_grid', allocation: 8000, gridSpacing: 0.03 },
    { code: 'MCD.US', name: '麦当劳', strategy: 'blue_chip_grid', allocation: 6000, gridSpacing: 0.03 },
    { code: 'NKE.US', name: '耐克', strategy: 'trend_follow', allocation: 6000, stopLoss: 0.18 },
    { code: 'DIS.US', name: '迪士尼', strategy: 'trend_follow', allocation: 6000, stopLoss: 0.18 },
];
// 模拟价格（备用）
exports.MOCK_PRICES = {
    // A股
    '600519.SH': 1450, '600036.SH': 38, '601318.SH': 45, '600900.SH': 26,
    '300750.SZ': 180, '002594.SZ': 280, '000858.SZ': 140, '000333.SZ': 70,
    // 美股
    'NVDA.US': 178, 'AAPL.US': 248, 'MSFT.US': 415, 'GOOGL.US': 175,
    'AMZN.US': 195, 'META.US': 500, 'TSLA.US': 260,
    // 港股
    '0700.HK': 350, '0941.HK': 65, '0388.HK': 280, '09988.HK': 75,
};
// 获取模拟价格（带波动）
function getMockPrice(code) {
    const basePrice = exports.MOCK_PRICES[code] || 100;
    const change = (Math.random() - 0.5) * 0.02; // ±1%
    return basePrice * (1 + change);
}
