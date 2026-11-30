const canvas = document.getElementById('game-board');
const ctx = canvas.getContext('2d');
const statusDiv = document.getElementById('status');
const btnAuto = document.getElementById('btn-auto');
const cellSize = 60;

let mapData = [];
let robot = {};
let patrolPoints = [];
let isAutoPatrolling = false;

// 初始化
async function init() {
    const mapRes = await fetch('/api/map');
    mapData = (await mapRes.json()).map;

    const patrolRes = await fetch('/api/patrol_points');
    patrolPoints = (await patrolRes.json()).points;

    await updateRobotState();
    draw();
}

async function updateRobotState() {
    const res = await fetch('/api/robot');
    robot = await res.json();
    if (robot.status === 'error') {
        statusDiv.innerText = "⚠️ 机器人异常，请重新操作";
        statusDiv.style.color = "red";
        stopAutoPatrol();
    } else if (!isAutoPatrolling) {
        statusDiv.innerText = `机器人状态：运行中 (坐标: ${robot.x}, ${robot.y})`;
        statusDiv.style.color = "green";
    }
}

async function sendAction(action) {
    const res = await fetch('/api/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: action })
    });
    const data = await res.json();
    
    if (!data.success) {
        alert(data.message);
    }
    
    robot = data.robot;
    if (robot.status === 'error') {
        statusDiv.innerText = "⚠️ 机器人移动受阻，发生异常";
        statusDiv.style.color = "red";
        stopAutoPatrol();
    } else if (!isAutoPatrolling) {
        statusDiv.innerText = `机器人状态：运行中 (坐标: ${robot.x}, ${robot.y})`;
        statusDiv.style.color = "green";
    }
    draw();
    return data.success;
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < mapData.length; y++) {
        for (let x = 0; x < mapData[y].length; x++) {
            ctx.fillStyle = mapData[y][x] === 1 ? "#555" : "#fff";
            ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
            ctx.strokeStyle = "#ccc";
            ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }
    }

    patrolPoints.forEach(p => {
        ctx.fillStyle = "#00FF00";
        ctx.beginPath();
        ctx.arc(p.x * cellSize + cellSize / 2, p.y * cellSize + cellSize / 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#008000";
        ctx.stroke();
    });

    if (robot.x !== undefined) {
        ctx.fillStyle = robot.status === 'error' ? "red" : "blue";
        ctx.beginPath();
        ctx.arc(robot.x * cellSize + cellSize / 2, robot.y * cellSize + cellSize / 2, cellSize / 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

// ============= 自动巡检核心逻辑 =============

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function startAutoPatrol() {
    if (isAutoPatrolling) return;
    isAutoPatrolling = true;
    btnAuto.disabled = true;
    btnAuto.innerText = "巡检中...";
    statusDiv.innerText = "🤖 自动巡检开始，正在规划路线...";
    statusDiv.style.color = "blue";

    for (let i = 0; i < patrolPoints.length; i++) {
        if (!isAutoPatrolling) break; 
        
        const target = patrolPoints[i];
        statusDiv.innerText = `🤖 正在前往巡检点 ${i + 1}/${patrolPoints.length}`;
        
        // 使用 BFS 算法计算路线
        const path = findPath(robot.x, robot.y, target.x, target.y);
        
        if (path.length > 0) {
            // 按路线移动
            for (let j = 1; j < path.length; j++) {
                if (!isAutoPatrolling) break;
                const nextStep = path[j];
                let action = "";
                if (nextStep.x > robot.x) action = "right";
                else if (nextStep.x < robot.x) action = "left";
                else if (nextStep.y > robot.y) action = "down";
                else if (nextStep.y < robot.y) action = "up";
                
                if (action) {
                    const success = await sendAction(action);
                    if (!success) break; // 如果撞墙了，中断当前路线
                    await sleep(300);
                }
            }

            // 如果顺利到达，打卡
            if (isAutoPatrolling && robot.x === target.x && robot.y === target.y) {
                statusDiv.innerText = `✅ 已到达巡检点 ${i + 1}，正在前往下一个...`;
                await sleep(500);
            }
        } else {
            // 如果 BFS 找不到路
            statusDiv.innerText = `❌ 目标点 (${target.x}, ${target.y}) 不可达，已跳过该点`;
            statusDiv.style.color = "orange";
            await sleep(1500);
            statusDiv.style.color = "blue";
        }
    }

    if (isAutoPatrolling) {
        statusDiv.innerText = "🎉 自动巡检完成！所有可达巡检点均已打卡。";
        statusDiv.style.color = "green";
        stopAutoPatrol();
    }
}

// ============= BFS 寻路算法 =============
// 在网格中找到一条避开障碍物的最短路径
function findPath(startX, startY, targetX, targetY) {
    // 节点队列：[{x, y, path: [{x,y}, ...]}]
    const queue = [{ x: startX, y: startY, path: [{ x: startX, y: startY }] }];
    const visited = new Set();
    visited.add(`${startX},${startY}`);

    // 上下左右四个方向
    const directions = [
        { dx: 0, dy: -1 }, // 上
        { dx: 0, dy: 1 },  // 下
        { dx: -1, dy: 0 }, // 左
        { dx: 1, dy: 0 }   // 右
    ];

    while (queue.length > 0) {
        const current = queue.shift();

        // 到达目标点
        if (current.x === targetX && current.y === targetY) {
            return current.path;
        }

        // 尝试四个方向
        for (let dir of directions) {
            const nx = current.x + dir.dx;
            const ny = current.y + dir.dy;

            // 检查边界
            if (nx < 0 || nx >= mapData[0].length || ny < 0 || ny >= mapData.length) continue;
            // 检查障碍物
            if (mapData[ny][nx] === 1) continue;
            // 检查是否走过
            if (visited.has(`${nx},${ny}`)) continue;

            visited.add(`${nx},${ny}`);
            queue.push({ x: nx, y: ny, path: [...current.path, { x: nx, y: ny }] });
        }
    }
    return []; // 找不到路径
}

function stopAutoPatrol() {
    isAutoPatrolling = false;
    btnAuto.disabled = false;
    btnAuto.innerText = "🤖 开始自动巡检";
}

// 设置自定义起点
async function setStartPoint() {
    const x = parseInt(document.getElementById('start-x').value);
    const y = parseInt(document.getElementById('start-y').value);

    const res = await fetch('/api/set_start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ x: x, y: y })
    });
    const data = await res.json();

    if (data.success) {
        robot = data.robot;
        statusDiv.innerText = `📍 起点已设置到 (${x}, ${y})`;
        statusDiv.style.color = "green";
        draw();
    } else {
        alert(data.message);
    }
}

// 修改原来的 startAutoPatrol，让它在开始前先获取输入框的值
async function startAutoPatrol() {
    if (isAutoPatrolling) return;
    
    // 启动前，自动把机器人拉到用户填写的起点
    await setStartPoint();
    
    // 如果设置起点失败（比如填在墙里了），就停止巡检
    if (robot.status === 'error') return;

    isAutoPatrolling = true;
    btnAuto.disabled = true;
    btnAuto.innerText = "巡检中...";
    statusDiv.innerText = "🤖 自动巡检开始，正在规划路线...";
    statusDiv.style.color = "blue";

    for (let i = 0; i < patrolPoints.length; i++) {
        if (!isAutoPatrolling) break; 
        
        const target = patrolPoints[i];
        statusDiv.innerText = `🤖 正在前往巡检点 ${i + 1}/${patrolPoints.length}`;
        
        // ... 后面的代码保持原样不变 ...
        const path = findPath(robot.x, robot.y, target.x, target.y);
        if (path.length > 0) {
            for (let j = 1; j < path.length; j++) {
                if (!isAutoPatrolling) break;
                const nextStep = path[j];
                let action = "";
                if (nextStep.x > robot.x) action = "right";
                else if (nextStep.x < robot.x) action = "left";
                else if (nextStep.y > robot.y) action = "down";
                else if (nextStep.y < robot.y) action = "up";
                
                if (action) {
                    const success = await sendAction(action);
                    if (!success) break; 
                    await sleep(300);
                }
            }
            if (isAutoPatrolling && robot.x === target.x && robot.y === target.y) {
                statusDiv.innerText = `✅ 已到达巡检点 ${i + 1}，正在前往下一个...`;
                await sleep(500);
            }
        } else {
            statusDiv.innerText = `❌ 目标点 (${target.x}, ${target.y}) 不可达，已跳过该点`;
            statusDiv.style.color = "orange";
            await sleep(1500);
            statusDiv.style.color = "blue";
        }
    }

    if (isAutoPatrolling) {
        statusDiv.innerText = "🎉 自动巡检完成！所有可达巡检点均已打卡。";
        statusDiv.style.color = "green";
        stopAutoPatrol();
    }
}
// 监听 Canvas 的点击事件（鼠标直接点地图加巡检点）
canvas.addEventListener('click', async (e) => {
    if (isAutoPatrolling) return; // 巡检中不能加
    
    // 获取鼠标点击位置，并换算成网格坐标
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    
    const gridX = Math.floor(clickX / cellSize);
    const gridY = Math.floor(clickY / cellSize);

    // 把坐标填入输入框，然后调用添加函数
    document.getElementById('patrol-x').value = gridX;
    document.getElementById('patrol-y').value = gridY;
    await addPatrolPointFromInput();
});

// 从输入框添加巡检点
async function addPatrolPointFromInput() {
    const x = parseInt(document.getElementById('patrol-x').value);
    const y = parseInt(document.getElementById('patrol-y').value);

    const res = await fetch('/api/add_patrol_point', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ x: x, y: y })
    });
    const data = await res.json();

    if (data.success) {
        patrolPoints = data.points;
        draw(); // 重新绘制画布，显示新的绿点
        statusDiv.innerText = `🎯 成功添加巡检点 (${x}, ${y})`;
        statusDiv.style.color = "green";
    } else {
        alert(data.message);
    }
}

// 清空所有巡检点
async function clearPatrolPoints() {
    if (!confirm("确定要清空所有巡检点吗？")) return;

    const res = await fetch('/api/clear_patrol_points', { method: 'POST' });
    const data = await res.json();

    if (data.success) {
        patrolPoints = [];
        draw(); // 重新绘制画布，绿点全消失
        statusDiv.innerText = "🗑️ 巡检点已清空";
        statusDiv.style.color = "gray";
    }
}
init();