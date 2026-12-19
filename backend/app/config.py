"""全局配置：路径、密钥、令牌有效期。"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent          # backend/
ROOT_DIR = BASE_DIR.parent                                  # 项目根目录
DATA_DIR = Path(os.environ.get("JSDLS_DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "jsdls.db"
FRONTEND_DIR = ROOT_DIR / "frontend"

# 生产环境请通过环境变量 JSDLS_SECRET 覆盖
SECRET_KEY = os.environ.get("JSDLS_SECRET", "jsdls-bigdata-platform-dev-secret-2026")
ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = int(os.environ.get("JSDLS_TOKEN_MINUTES", "720"))

APP_NAME = "江苏省大数据中心一体化管理平台"
APP_VERSION = "1.0.0"
