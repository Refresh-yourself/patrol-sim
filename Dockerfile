# 使用 Python 轻量级镜像
FROM python:3.10-slim

# 设置工作目录
WORKDIR /app

# 安装依赖
RUN pip install flask

# 复制前后端代码
COPY backend/ ./backend/
COPY frontend/ ./frontend/

# 暴露端口
EXPOSE 3000

# 启动后端服务 (同时也会托管前端页面)
WORKDIR /app/backend
CMD ["python", "app.py"]