const canvas = document.getElementById('game-board');
const ctx = canvas.getContext('2d');
const statusDiv = document.getElementById('status');
const cellSize = 60; // 每个格子60px

let mapData = [];
let robot = {};

// 初始化，获取地图和机器人状态
async function init() {
    const mapRes = await fetch('/api/map');
    const mapJson = await mapRes.json();
    mapData = mapJson.map;

    await updateRobotState();
    draw();
}

// 获取最新机器人状态
async function updateRobotState() {
    const res = await fetch('/api/robot');
    robot = await res.json();
    if (robot.status === 'error') {
        statusDiv.innerText = "⚠️ 机器人异常，请重新操作";
        statusDiv.style.color = "red";
    } else {
        statusDiv.innerText = `机器人状态：运行中 (坐标: ${robot.x}, ${robot.y})`;
        statusDiv.style.color = "green";
    }
}

// 发送控制指令
async function sendAction(action) {
    const res = await fetch('/api/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: action })
    });
    const data = await res.json();
    
    if (!data.success) {
        alert(data.message); // 弹出异常提示
    }
    
    robot = data.robot;
    if (robot.status === 'error') {
        statusDiv.innerText = "⚠️ 机器人移动受阻，发生异常";
        statusDiv.style.color = "red";
    } else {
        statusDiv.innerText = `机器人状态：运行中 (坐标: ${robot.x}, ${robot.y})`;
        statusDiv.style.color = "green";
    }
    draw();
}

// 绘制 Canvas
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 画地图
    for (let y = 0; y < mapData.length; y++) {
        for (let x = 0; x < mapData[y].length; x++) {
            if (mapData[y][x] === 1) {
                ctx.fillStyle = "#555"; // 障碍物
            } else {
                ctx.fillStyle = "#fff"; // 空地
            }
            ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
            ctx.strokeStyle = "#ccc";
            ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }
    }

    // 画机器人
    if (robot.x !== undefined && robot.y !== undefined) {
        ctx.fillStyle = robot.status === 'error' ? "red" : "blue"; // 异常变红，正常为蓝
        ctx.beginPath();
        ctx.arc(
            robot.x * cellSize + cellSize / 2,
            robot.y * cellSize + cellSize / 2,
            cellSize / 3, 0, Math.PI * 2
        );
        ctx.fill();
    }
}

// 启动
init();