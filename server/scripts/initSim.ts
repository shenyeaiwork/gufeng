import { PrismaClient } from '@prisma/client'
import { CN_STOCKS, US_STOCKS, getMockPrice } from '../src/config/simStocks'

const prisma = new PrismaClient()

async function initSimWithData() {
  console.log('🚀 初始化模拟盘数据...\n')

  // 1. 创建/重置A股账户
  let cnAccount = await prisma.simAccount.findFirst({ where: { market: 'CN' } })
  if (cnAccount) {
    await prisma.simPosition.deleteMany({ where: { accountId: cnAccount.id } })
    await prisma.simAccount.update({
      where: { id: cnAccount.id },
      data: { cash: 1000000, totalAsset: 1000000, name: 'A股模拟账户' }
    })
  } else {
    cnAccount = await prisma.simAccount.create({
      data: { name: 'A股模拟账户', market: 'CN', cash: 1000000, totalAsset: 1000000 }
    })
  }

  // 2. 创建/重置美股账户
  let usAccount = await prisma.simAccount.findFirst({ where: { market: 'US' } })
  if (usAccount) {
    await prisma.simPosition.deleteMany({ where: { accountId: usAccount.id } })
    await prisma.simAccount.update({
      where: { id: usAccount.id },
      data: { cash: 500000, totalAsset: 500000, name: '美股模拟账户' }
    })
  } else {
    usAccount = await prisma.simAccount.create({
      data: { name: '美股模拟账户', market: 'US', cash: 500000, totalAsset: 500000 }
    })
  }

  // 3. 创建A股持仓
  let cnCash = 1000000
  console.log('📊 A股持仓:')
  for (const stock of CN_STOCKS) {
    const price = getMockPrice(stock.code)
    const quantity = Math.floor(stock.allocation / price / 100) * 100
    const cost = price * quantity
    
    if (quantity > 0 && cnCash >= cost) {
      await prisma.simPosition.create({
        data: {
          accountId: cnAccount.id,
          stockCode: stock.code,
          stockName: stock.name,
          quantity,
          avgCost: price,
          currentPrice: price
        }
      })
      cnCash -= cost
      console.log(`  ✅ ${stock.name} (${stock.code}): ${quantity}股 @ ¥${price.toFixed(2)} = ¥${cost.toLocaleString()}`)
    }
  }

  // 4. 创建美股持仓
  let usCash = 500000
  console.log('\n📊 美股持仓:')
  for (const stock of US_STOCKS) {
    const price = getMockPrice(stock.code)
    const quantity = Math.floor(stock.allocation / price)
    const cost = price * quantity
    
    if (quantity > 0 && usCash >= cost) {
      await prisma.simPosition.create({
        data: {
          accountId: usAccount.id,
          stockCode: stock.code,
          stockName: stock.name,
          quantity,
          avgCost: price,
          currentPrice: price
        }
      })
      usCash -= cost
      console.log(`  ✅ ${stock.name} (${stock.code}): ${quantity}股 @ $${price.toFixed(2)} = $${cost.toLocaleString()}`)
    }
  }

  // 5. 更新账户资产
  const cnPositions = await prisma.simPosition.findMany({ where: { accountId: cnAccount.id } })
  const usPositions = await prisma.simPosition.findMany({ where: { accountId: usAccount.id } })
  
  const cnPositionValue = cnPositions.reduce((sum, p) => sum + p.currentPrice * p.quantity, 0)
  const usPositionValue = usPositions.reduce((sum, p) => sum + p.currentPrice * p.quantity, 0)

  await prisma.simAccount.update({
    where: { id: cnAccount.id },
    data: { cash: cnCash, totalAsset: cnCash + cnPositionValue }
  })

  await prisma.simAccount.update({
    where: { id: usAccount.id },
    data: { cash: usCash, totalAsset: usCash + usPositionValue }
  })

  // 6. 输出汇总
  console.log('\n💰 账户汇总:')
  console.log(`  A股: 现金 ¥${cnCash.toLocaleString()} + 持仓 ¥${cnPositionValue.toLocaleString()} = ¥${(cnCash + cnPositionValue).toLocaleString()}`)
  console.log(`  美股: 现金 $${usCash.toLocaleString()} + 持仓 $${usPositionValue.toLocaleString()} = $${(usCash + usPositionValue).toLocaleString()}`)
  console.log(`\n  总资产: ¥${(cnCash + cnPositionValue + (usCash + usPositionValue) * 7).toLocaleString()}`)

  console.log('\n✅ 模拟盘初始化完成！')
}

initSimWithData()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
