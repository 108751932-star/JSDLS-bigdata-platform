"""一键启动脚本：python run.py [端口]
默认 8000 端口，浏览器访问 http://127.0.0.1:8000
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
# 依赖安装在 E:\WorkBuddy\tools\jsdls-deps（或通过环境变量 JSDLS_DEPS 指定）
for deps in [os.environ.get("JSDLS_DEPS", ""), r"E:\WorkBuddy\tools\jsdls-deps"]:
    if deps and Path(deps).exists() and deps not in sys.path:
        sys.path.insert(0, deps)

import uvicorn  # noqa: E402

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("JSDLS_PORT", "8000"))
    host = os.environ.get("JSDLS_HOST", "127.0.0.1")
    print(f"江苏省大数据中心一体化管理平台启动中： http://{host}:{port}")
    uvicorn.run("app.main:app", host=host, port=port, reload=False, log_level="info")
