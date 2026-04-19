"use strict";
/**
 * 模型自动路由服务
 * 主模型失败/超时时自动切换备用模型
 *
 * 支持的模型: GLM-5, Kimi, Gemini
 * 路由策略: 主 -> 备用 -> 最终备用
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.routeModel = routeModel;
exports.getModelStatuses = getModelStatuses;
exports.getAvailableModel = getAvailableModel;
const axios_1 = __importDefault(require("axios"));
// 环境变量中读取API密钥
const getApiKeys = () => ({
    glm: process.env.GLM_API_KEY || '',
    kimi: process.env.KIMI_API_KEY || '',
    gemini: process.env.GEMINI_API_KEY || '',
});
// 模型配置
const MODELS = {
    primary: {
        name: 'GLM-5',
        provider: '智谱AI',
        endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
        timeout: 15000,
    },
    backup: {
        name: 'Kimi',
        provider: '月之暗面',
        endpoint: 'https://api.moonshot.cn/v1/chat/completions',
        timeout: 20000,
    },
    fallback: {
        name: 'Gemini',
        provider: 'Google',
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
        timeout: 15000,
    }
};
/**
 * 测试单个模型连接
 */
async function testModel(modelKey) {
    const config = MODELS[modelKey];
    const apiKeys = getApiKeys();
    let apiKey = '';
    if (modelKey === 'primary')
        apiKey = apiKeys.glm;
    else if (modelKey === 'backup')
        apiKey = apiKeys.kimi;
    else
        apiKey = apiKeys.gemini;
    if (!apiKey) {
        return { name: config.name, provider: config.provider, available: false, error: '未配置API密钥' };
    }
    const startTime = Date.now();
    try {
        let requestBody = {};
        let endpoint = config.endpoint;
        let headers = { 'Content-Type': 'application/json' };
        if (modelKey === 'primary') {
            requestBody = { model: 'glm-5', messages: [{ role: 'user', content: 'hi' }], max_tokens: 5 };
            headers['Authorization'] = `Bearer ${apiKey}`;
        }
        else if (modelKey === 'backup') {
            requestBody = { model: 'kimi-latest', messages: [{ role: 'user', content: 'hi' }], max_tokens: 5 };
            headers['Authorization'] = `Bearer ${apiKey}`;
        }
        else {
            endpoint = `${config.endpoint}?key=${apiKey}`;
            requestBody = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], generationConfig: { maxOutputTokens: 5 } };
        }
        const response = await axios_1.default.post(endpoint, requestBody, { headers, timeout: config.timeout });
        const latency = Date.now() - startTime;
        return { name: config.name, provider: config.provider, available: true, latency };
    }
    catch (error) {
        const latency = Date.now() - startTime;
        let errorMsg = error.message;
        if (error.response?.status === 401)
            errorMsg = '认证失败';
        else if (error.response?.status === 403)
            errorMsg = '权限不足';
        else if (error.response?.status === 429)
            errorMsg = '配额用尽';
        else if (error.code === 'ECONNABORTED')
            errorMsg = '请求超时';
        return { name: config.name, provider: config.provider, available: false, latency, error: errorMsg };
    }
}
/**
 * 调用单个模型
 */
async function callModel(modelKey, messages, options) {
    const config = MODELS[modelKey];
    const apiKeys = getApiKeys();
    let apiKey = '';
    if (modelKey === 'primary')
        apiKey = apiKeys.glm;
    else if (modelKey === 'backup')
        apiKey = apiKeys.kimi;
    else
        apiKey = apiKeys.gemini;
    if (!apiKey) {
        return { success: false, error: '未配置API密钥', latency: 0 };
    }
    const startTime = Date.now();
    try {
        let requestBody = {};
        let endpoint = config.endpoint;
        let headers = { 'Content-Type': 'application/json' };
        if (modelKey === 'primary') {
            requestBody = { model: 'glm-5', messages, temperature: options.temperature ?? 0.7, max_tokens: options.maxTokens ?? 2048 };
            headers['Authorization'] = `Bearer ${apiKey}`;
        }
        else if (modelKey === 'backup') {
            requestBody = { model: 'kimi-latest', messages, temperature: options.temperature ?? 0.7, max_tokens: options.maxTokens ?? 2048 };
            headers['Authorization'] = `Bearer ${apiKey}`;
        }
        else {
            endpoint = `${config.endpoint}?key=${apiKey}`;
            requestBody = {
                contents: messages.map((m) => ({ role: m.role === 'system' ? 'model' : m.role, parts: [{ text: m.content }] })),
                generationConfig: { temperature: options.temperature ?? 0.7, maxOutputTokens: options.maxTokens ?? 2048 }
            };
        }
        const response = await axios_1.default.post(endpoint, requestBody, { headers, timeout: config.timeout });
        const latency = Date.now() - startTime;
        return { success: true, data: response.data, latency };
    }
    catch (error) {
        const latency = Date.now() - startTime;
        let errorMsg = error.message;
        if (error.response?.data?.error?.message)
            errorMsg = error.response.data.error.message;
        else if (error.response?.data?.error?.status_msg)
            errorMsg = error.response.data.error.status_msg;
        return { success: false, error: errorMsg, latency };
    }
}
/**
 * 路由核心逻辑：主模型失败则切换备用
 */
async function routeModel(request) {
    const messages = [];
    if (request.systemPrompt) {
        messages.push({ role: 'system', content: request.systemPrompt });
    }
    messages.push({ role: 'user', content: request.message });
    const options = {
        temperature: request.temperature ?? 0.7,
        maxTokens: request.maxTokens ?? 2048,
    };
    const attempts = [];
    // 1. 尝试主模型 (GLM)
    console.log(`[ModelRouter] 尝试主模型: ${MODELS.primary.name}`);
    const primaryResult = await callModel('primary', messages, options);
    attempts.push(MODELS.primary.name);
    if (primaryResult.success) {
        const reply = primaryResult.data?.choices?.[0]?.message?.content || '';
        console.log(`[ModelRouter] 主模型成功 (${primaryResult.latency}ms)`);
        return { success: true, reply, model: MODELS.primary.name, latency: primaryResult.latency, attempts };
    }
    console.log(`[ModelRouter] 主模型失败: ${primaryResult.error}`);
    // 2. 备用模型 (Kimi)
    console.log(`[ModelRouter] 切换备用模型: ${MODELS.backup.name}`);
    const backupResult = await callModel('backup', messages, options);
    attempts.push(MODELS.backup.name);
    if (backupResult.success) {
        const reply = backupResult.data?.choices?.[0]?.message?.content || '';
        console.log(`[ModelRouter] 备用模型成功 (${backupResult.latency}ms)`);
        return { success: true, reply, model: MODELS.backup.name, latency: backupResult.latency, attempts };
    }
    console.log(`[ModelRouter] 备用模型失败: ${backupResult.error}`);
    // 3. 最终备用 (Gemini)
    console.log(`[ModelRouter] 切换最后模型: ${MODELS.fallback.name}`);
    const fallbackResult = await callModel('fallback', messages, options);
    attempts.push(MODELS.fallback.name);
    if (fallbackResult.success) {
        const reply = fallbackResult.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        console.log(`[ModelRouter] 最终备用成功 (${fallbackResult.latency}ms)`);
        return { success: true, reply, model: MODELS.fallback.name, latency: fallbackResult.latency, attempts };
    }
    // 全部失败
    console.error(`[ModelRouter] 所有模型均失败`);
    return {
        success: false,
        reply: '',
        model: 'none',
        error: `GLM: ${primaryResult.error || '未配置'}, Kimi: ${backupResult.error || '未配置'}, Gemini: ${fallbackResult.error || '未配置'}`,
        latency: 0,
        attempts,
    };
}
/**
 * 获取所有模型状态
 */
async function getModelStatuses() {
    const [primary, backup, fallback] = await Promise.all([
        testModel('primary'),
        testModel('backup'),
        testModel('fallback'),
    ]);
    return [primary, backup, fallback];
}
/**
 * 获取当前可用的模型（第一个可用的）
 */
async function getAvailableModel() {
    const statuses = await getModelStatuses();
    const available = statuses.find(s => s.available);
    return available?.name || 'none';
}
exports.default = { routeModel, getModelStatuses, getAvailableModel, MODELS };
