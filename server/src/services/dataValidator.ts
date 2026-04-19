/**
 * 数据校验服务
 * 功能：
 * 1. 校验持仓价格合理性
 * 2. 校验账户资金平衡
 * 3. 校验异常数据
 * 4. 自动告警
 */

import { PrismaClient } from '@prisma/client'
import { getRealPrice } from './simTrading'
import { getMockPrice } from '../config/simStocks'

const prisma = new PrismaClient()

// 校验规则配置
const VALIDATION_RULES = {
  // A股价格范围 (元)
  CN: { min: 1, max: 3000 },
  // 港股价格范围 (港币)
  HK: { min: 1, max: 1000 },
  // 美股价格范围 (美元)
  US: { min: 1, max: 10000 },
  // 单笔交易最大金额
  maxTradeAmount: 500000,
  // 最大持仓数量
  maxPositionQty: 100000,
  // 价格偏差告警阈值 (%)
  priceDeviationAlert: 20,
  // 价格偏差严重告警阈值 (%)
  priceDeviationCritical: 50,
}

// 校验结果
interface ValidationResult {
  passed: boolean
  errors: ValidationError[]
  warnings: ValidationWarning[]
  stats: ValidationStats
}

interface ValidationError {
  type: 'ERROR'
  category: string
  message: string
  details: any
}

interface ValidationWarning {
  type: 'WARNING'
  category: string
  message: string
  details: any
}

interface ValidationStats {
  totalPositions: number
  totalAccounts: number
  checkedAt: string
  duration: number
}

/**
 * 获取市场代码
 */
function getMarket(code: string): 'CN' | 'HK' | 'US' {
  if (code.endsWith('.HK')) return 'HK'
  if (code.endsWith('.US')) return 'US'
  return 'CN'
}

/**
 * 校验单个持仓价格
 */
async function validatePosition(pos: any): Promise<{ errors: ValidationError[], warnings: ValidationWarning[] }> {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  
  const market = getMarket(pos.stockCode)
  const rules = VALIDATION_RULES[market]
  
  // 1. 检查价格范围
  if (pos.currentPrice < rules.min || pos.currentPrice > rules.max) {
    errors.push({
      type: 'ERROR',
      category: 'PRICE_RANGE',
      message: `价格超出合理范围: ${pos.stockCode}`,
      details: { price: pos.currentPrice, range: `${rules.min}-${rules.max}`, market }
    })
  }
  
  // 2. 检查持仓数量
  if (pos.quantity <= 0 || pos.quantity > VALIDATION_RULES.maxPositionQty) {
    errors.push({
      type: 'ERROR',
      category: 'QUANTITY_INVALID',
      message: `持仓数量异常: ${pos.stockCode}`,
      details: { quantity: pos.quantity, max: VALIDATION_RULES.maxPositionQty }
    })
  }
  
  // 3. 检查成本价
  if (pos.avgCost <= 0) {
    errors.push({
      type: 'ERROR',
      category: 'AVGCOST_INVALID',
      message: `成本价异常: ${pos.stockCode}`,
      details: { avgCost: pos.avgCost }
    })
  }
  
  // 4. 检查价格与成本偏差
  const deviation = Math.abs((pos.currentPrice - pos.avgCost) / pos.avgCost * 100)
  if (deviation > VALIDATION_RULES.priceDeviationCritical) {
    errors.push({
      type: 'ERROR',
      category: 'PRICE_DEVIATION_CRITICAL',
      message: `价格偏差过大(疑似数据错误): ${pos.stockCode}`,
      details: { avgCost: pos.avgCost, currentPrice: pos.currentPrice, deviation: deviation.toFixed(2) + '%' }
    })
  } else if (deviation > VALIDATION_RULES.priceDeviationAlert) {
    warnings.push({
      type: 'WARNING',
      category: 'PRICE_DEVIATION',
      message: `价格偏差较大: ${pos.stockCode}`,
      details: { avgCost: pos.avgCost, currentPrice: pos.currentPrice, deviation: deviation.toFixed(2) + '%' }
    })
  }
  
  // 5. 检查市值计算
  const calculatedValue = pos.currentPrice * pos.quantity
  if (calculatedValue > VALIDATION_RULES.maxTradeAmount) {
    warnings.push({
      type: 'WARNING',
      category: 'LARGE_POSITION',
      message: `持仓市值较大: ${pos.stockCode}`,
      details: { value: calculatedValue }
    })
  }
  
  return { errors, warnings }
}

/**
 * 校验账户资金平衡
 */
async function validateAccount(account: any, positions: any[]): Promise<{ errors: ValidationError[], warnings: ValidationWarning[] }> {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  
  // 计算持仓总市值
  const positionValue = positions.reduce((sum: number, p: any) => sum + p.currentPrice * p.quantity, 0)
  const calculatedTotal = account.cash + positionValue
  
  // 检查资金平衡 (允许0.01误差)
  if (Math.abs(calculatedTotal - account.totalAsset) > 0.01) {
    errors.push({
      type: 'ERROR',
      category: 'BALANCE_MISMATCH',
      message: `账户资金不平衡: ${account.name}`,
      details: { 
        cash: account.cash, 
        positionValue, 
        totalAsset: account.totalAsset,
        calculatedTotal,
        diff: (calculatedTotal - account.totalAsset).toFixed(2)
      }
    })
  }
  
  // 检查现金为负
  if (account.cash < 0) {
    errors.push({
      type: 'ERROR',
      category: 'NEGATIVE_CASH',
      message: `现金为负: ${account.name}`,
      details: { cash: account.cash }
    })
  }
  
  // 检查总资产为负
  if (account.totalAsset < 0) {
    errors.push({
      type: 'ERROR',
      category: 'NEGATIVE_ASSET',
      message: `总资产为负: ${account.name}`,
      details: { totalAsset: account.totalAsset }
    })
  }
  
  return { errors, warnings }
}

/**
 * 对比实时价格与记录价格
 */
async function validatePriceAccuracy(positions: any[]): Promise<{ errors: ValidationError[], warnings: ValidationWarning[] }> {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  
  for (const pos of positions) {
    try {
      const realPrice = await getRealPrice(pos.stockCode)
      if (realPrice && realPrice > 0) {
        const deviation = Math.abs((realPrice - pos.currentPrice) / pos.currentPrice * 100)
        
        // 价格偏差超过10%告警
        if (deviation > 10) {
          warnings.push({
            type: 'WARNING',
            category: 'PRICE_STALE',
            message: `价格可能过时: ${pos.stockCode}`,
            details: { 
              recordedPrice: pos.currentPrice, 
              realPrice, 
              deviation: deviation.toFixed(2) + '%' 
            }
          })
        }
      }
    } catch (e) {
      // 忽略单个错误，继续检查其他持仓
    }
  }
  
  return { errors, warnings }
}

/**
 * 执行完整校验
 */
export async function runDataValidation(): Promise<ValidationResult> {
  const startTime = Date.now()
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  
  console.log('🔍 开始数据校验...')
  
  // 1. 获取所有数据
  const accounts = await prisma.simAccount.findMany()
  const positions = await prisma.position.findMany()
  
  console.log(`📊 校验 ${positions.length} 个持仓, ${accounts.length} 个账户`)
  
  // 2. 校验每个持仓
  for (const pos of positions) {
    const result = await validatePosition(pos)
    errors.push(...result.errors)
    warnings.push(...result.warnings)
  }
  
  // 3. 校验每个账户
  for (const account of accounts) {
    const accountPositions = positions.filter((p: any) => p.accountId === account.id)
    const result = await validateAccount(account, accountPositions)
    errors.push(...result.errors)
    warnings.push(...result.warnings)
  }
  
  // 4. 价格准确性抽样校验 (最多10个)
  const samplePositions = positions.slice(0, 10)
  const priceResult = await validatePriceAccuracy(samplePositions)
  errors.push(...priceResult.errors)
  warnings.push(...priceResult.warnings)
  
  const duration = Date.now() - startTime
  
  const result: ValidationResult = {
    passed: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalPositions: positions.length,
      totalAccounts: accounts.length,
      checkedAt: new Date().toISOString(),
      duration
    }
  }
  
  // 打印报告
  printValidationReport(result)
  
  return result
}

/**
 * 打印校验报告
 */
function printValidationReport(result: ValidationResult) {
  console.log('\n' + '='.repeat(60))
  console.log('📋 数据校验报告')
  console.log('='.repeat(60))
  console.log(`检查时间: ${result.stats.checkedAt}`)
  console.log(`持仓数: ${result.stats.totalPositions}`)
  console.log(`账户数: ${result.stats.totalAccounts}`)
  console.log(`耗时: ${result.stats.duration}ms`)
  console.log('-'.repeat(60))
  
  if (result.passed && result.warnings.length === 0) {
    console.log('✅ 校验通过，无异常')
  } else {
    if (result.errors.length > 0) {
      console.log(`\n🔴 错误 (${result.errors.length}):`)
      result.errors.forEach((e, i) => {
        console.log(`  ${i + 1}. [${e.category}] ${e.message}`)
        console.log(`     详情: ${JSON.stringify(e.details)}`)
      })
    }
    
    if (result.warnings.length > 0) {
      console.log(`\n🟡 警告 (${result.warnings.length}):`)
      result.warnings.forEach((w, i) => {
        console.log(`  ${i + 1}. [${w.category}] ${w.message}`)
        console.log(`     详情: ${JSON.stringify(w.details)}`)
      })
    }
  }
  
  console.log('='.repeat(60))
}

/**
 * 获取校验统计 (不执行完整校验)
 */
export async function getValidationStats(): Promise<{
  positions: number
  accounts: number
  lastCheck: string | null
}> {
  const positions = await prisma.position.count()
  const accounts = await prisma.simAccount.count()
  
  return {
    positions,
    accounts,
    lastCheck: new Date().toISOString()
  }
}
