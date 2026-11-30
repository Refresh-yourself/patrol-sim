from flask import Flask, jsonify, request, send_from_directory

app = Flask(__name__, static_folder='../frontend', static_url_path='')

MAP_DATA = [
    [0, 0, 0, 0, 0],
    [0, 1, 1, 0, 0],
    [0, 0, 0, 0, 0],
    [0, 0, 1, 1, 0],
    [0, 0, 0, 0, 0]
]

robot_state = {
    "x": 0,
    "y": 0,
    "direction": "E",
    "status": "idle"
}

# 【新增】预设的自动巡检点 (x, y)，避开障碍物
PATROL_POINTS = [
    
]

@app.route('/')
def index():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/api/map', methods=['GET'])
def get_map():
    return jsonify({"map": MAP_DATA})

@app.route('/api/robot', methods=['GET'])
def get_robot():
    return jsonify(robot_state)

# 【新增】获取巡检点接口
@app.route('/api/patrol_points', methods=['GET'])
def get_patrol_points():
    return jsonify({"points": PATROL_POINTS})

@app.route('/api/control', methods=['POST'])
def control_robot():
    data = request.json
    action = data.get("action")
    
    if robot_state["status"] == "error":
        robot_state["status"] = "idle"

    new_x, new_y = robot_state["x"], robot_state["y"]
    if action == "up": new_y -= 1; robot_state["direction"] = "N"
    elif action == "down": new_y += 1; robot_state["direction"] = "S"
    elif action == "left": new_x -= 1; robot_state["direction"] = "W"
    elif action == "right": new_x += 1; robot_state["direction"] = "E"

    if new_x < 0 or new_x >= len(MAP_DATA[0]) or new_y < 0 or new_y >= len(MAP_DATA):
        robot_state["status"] = "error"
        return jsonify({"success": False, "message": "异常：机器人撞到了地图边界！", "robot": robot_state})
    
    if MAP_DATA[new_y][new_x] == 1:
        robot_state["status"] = "error"
        return jsonify({"success": False, "message": "异常：前方有障碍物，移动受阻！", "robot": robot_state})

    robot_state["x"] = new_x
    robot_state["y"] = new_y
    return jsonify({"success": True, "robot": robot_state})
# 【新增】设置机器人起始点接口
@app.route('/api/set_start', methods=['POST'])
def set_start():
    data = request.json
    try:
        x = int(data.get("x"))
        y = int(data.get("y"))
    except (ValueError, TypeError):
        return jsonify({"success": False, "message": "请输入有效的数字！"})

    # 检查是否越界
    if x < 0 or x >= len(MAP_DATA[0]) or y < 0 or y >= len(MAP_DATA):
        return jsonify({"success": False, "message": "起点超出了地图边界！"})
    
    # 检查是否是障碍物
    if MAP_DATA[y][x] == 1:
        return jsonify({"success": False, "message": "起点不能设置在障碍物上！"})

    # 更新状态
    robot_state["x"] = x
    robot_state["y"] = y
    robot_state["status"] = "idle"
    return jsonify({"success": True, "message": "起始点设置成功", "robot": robot_state})

# 【新增】添加巡检点接口
@app.route('/api/add_patrol_point', methods=['POST'])
def add_patrol_point():
    data = request.json
    try:
        x = int(data.get("x"))
        y = int(data.get("y"))
    except (ValueError, TypeError):
        return jsonify({"success": False, "message": "请输入有效的数字！"})

    # 边界检查
    if x < 0 or x >= len(MAP_DATA[0]) or y < 0 or y >= len(MAP_DATA):
        return jsonify({"success": False, "message": "巡检点超出了地图边界！"})
    
    # 障碍物检查（不能把巡检点设在墙里）
    if MAP_DATA[y][x] == 1:
        return jsonify({"success": False, "message": "巡检点不能设置在障碍物上！"})

    # 查重（避免重复添加同一个点）
    for p in PATROL_POINTS:
        if p["x"] == x and p["y"] == y:
            return jsonify({"success": False, "message": "该位置已经是巡检点了！"})

    PATROL_POINTS.append({"x": x, "y": y})
    return jsonify({"success": True, "message": "添加成功", "points": PATROL_POINTS})

# 【新增】清空巡检点接口
@app.route('/api/clear_patrol_points', methods=['POST'])
def clear_patrol_points():
    global PATROL_POINTS
    PATROL_POINTS = []
    return jsonify({"success": True, "points": PATROL_POINTS})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=3000)