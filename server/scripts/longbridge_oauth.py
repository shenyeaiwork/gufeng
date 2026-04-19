#!/usr/bin/env python3
"""
LongBridge OAuth 授权脚本
"""
import os
import sys
import json
from longbridge.oauth import OAuthBuilder

# 你的 client_id
CLIENT_ID = "4079bc89-f47f-4971-9b2d-4c3aecf91f6a"

def main():
    print("🚀 正在启动 LongBridge OAuth 授权流程...")
    print()
    
    oauth = OAuthBuilder(CLIENT_ID).build(
        lambda url: print(f"📋 请在浏览器中打开以下链接授权:\n\n{url}\n")
    )
    
    config = oauth.config()
    print("✅ 授权成功！")
    print()
    print("📁 Token 已保存到:")
    print(f"   ~/.longbridge/openapi/tokens/{CLIENT_ID}")
    print()
    
    # 测试连接
    from longbridge.openapi import TradeContext
    ctx = TradeContext(config)
    try:
        bal = ctx.account_balance()
        print("💰 账户信息:")
        for b in bal:
            print(f"   {b.currency}: 总现金={b.total_cash}, 可用={b.cash_infos[0].available_cash if b.cash_infos else 'N/A'}")
    except Exception as e:
        print(f"⚠️ 获取账户信息失败: {e}")
    
    print()
    print("🎉 LongBridge 配置完成！")

if __name__ == "__main__":
    main()
