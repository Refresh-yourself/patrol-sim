from flask import Flask, jsonify, request, send_from_directory
import os

# 配置静态文件夹指向前端的目录
app = Flask(__name__, static_folder='../frontend', static_url_path='')

# 1. 预设地图 (0表示空地，1表示障碍物/墙)
MAP_DATA = [
    [0, 0, 0, 0, 0],
    [0, 1, 1, 0, 0],
    [0, 0, 0, 0, 0],
    [0, 0, 1, 1, 0],
    [0, 0, 0, 0, 0]
]

# 2. 预设机器人状态
robot_state = {
    "x": 0,
    "y": 0,
    "direction": "E", # E, S, W, N (东南西北)
    "status": "idle"  # idle, error
}

# ---------------- 接口 API ----------------

@app.route('/')
def index():
    # 访问根路径时，直接返回前端首页
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/api/map', methods=['GET'])
def get_map():
    # 获取地图
    return jsonify({"map": MAP_DATA})

@app.route('/api/robot', methods=['GET'])
def get_robot():
    # 获取机器人最新状态
    return jsonify(robot_state)

@app.route('/api/control', methods=['POST'])
def control_robot():
    # 处理控制指令（对应你文档里的“发送手动控制指令”）
    data = request.json
    action = data.get("action") # up, down, left, right
    
    # 如果当前是错误状态，先重置
    if robot_state["status"] == "error":
        robot_state["status"] = "idle"

    # 预计算新坐标
    new_x, new_y = robot_state["x"], robot_state["y"]
    if action == "up": new_y -= 1; robot_state["direction"] = "N"
    elif action == "down": new_y += 1; robot_state["direction"] = "S"
    elif action == "left": new_x -= 1; robot_state["direction"] = "W"
    elif action == "right": new_x += 1; robot_state["direction"] = "E"

    # 检查边界
    if new_x < 0 or new_x >= len(MAP_DATA[0]) or new_y < 0 or new_y >= len(MAP_DATA):
        robot_state["status"] = "error"
        return jsonify({"success": False, "message": "异常：机器人撞到了地图边界！", "robot": robot_state})
    
    # 检查障碍物 (图1的“简单异常处理”选做项)
    if MAP_DATA[new_y][new_x] == 1:
        robot_state["status"] = "error"
        return jsonify({"success": False, "message": "异常：前方有障碍物，移动受阻！", "robot": robot_state})

    # 更新坐标
    robot_state["x"] = new_x
    robot_state["y"] = new_y
    return jsonify({"success": True, "robot": robot_state})

if __name__ == '__main__':
    # 监听 3000 端口
    app.run(host='0.0.0.0', port=3000)