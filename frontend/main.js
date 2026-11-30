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

    // 画地图
    for (let y = 0; y < mapData.length; y++) {
        for (let x = 0; x < mapData[y].length; x++) {
            ctx.fillStyle = mapData[y][x] === 1 ? "#555" : "#fff";
            ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
            ctx.strokeStyle = "#ccc";
            ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }
    }

    // 画巡检点
    patrolPoints.forEach(p => {
        const isFault = mapData[p.y][p.x] === 1;
        ctx.fillStyle = isFault ? "#FF0000" : "#00FF00"; 
        ctx.beginPath();
        ctx.arc(p.x * cellSize + cellSize / 2, p.y * cellSize + cellSize / 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isFault ? "#8B0000" : "#008000";
        ctx.stroke();

        if (isFault) {
            ctx.strokeStyle = "white";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(p.x * cellSize + cellSize / 2 - 4, p.y * cellSize + cellSize / 2 - 4);
            ctx.lineTo(p.x * cellSize + cellSize / 2 + 4, p.y * cellSize + cellSize / 2 + 4);
            ctx.moveTo(p.x * cellSize + cellSize / 2 + 4, p.y * cellSize + cellSize / 2 - 4);
            ctx.lineTo(p.x * cellSize + cellSize / 2 - 4, p.y * cellSize + cellSize / 2 + 4);
            ctx.stroke();
            ctx.lineWidth = 1; 
        }
    });

    // 画机器人
    if (robot.x !== undefined) {
        ctx.fillStyle = robot.status === 'error' ? "red" : "blue";
        ctx.beginPath();
        ctx.arc(robot.x * cellSize + cellSize / 2, robot.y * cellSize + cellSize / 2, cellSize / 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

// ============= 自动巡检核心逻辑 =============

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// 这是唯一的一个 startAutoPatrol 函数
async function startAutoPatrol() {
    if (isAutoPatrolling) return;
    
    // 1. 先设置起点
    await setStartPoint();
    if (robot.status === 'error') return;

    if (patrolPoints.length === 0) {
        alert("请先添加巡检点！");
        return;
    }

    // 【新增】记录下当前出发的起点坐标
    const startX = robot.x;
    const startY = robot.y;

    isAutoPatrolling = true;
    btnAuto.disabled = true;
    btnAuto.innerText = "巡检中...";
    
    let normalChecked = 0;
    let faultCount = 0;

    statusDiv.innerText = "🤖 自动巡检开始，正在规划路线...";
    statusDiv.style.color = "blue";

    // 2. 开始遍历所有巡检点
    for (let i = 0; i < patrolPoints.length; i++) {
        if (!isAutoPatrolling) break; 
        
        const target = patrolPoints[i];
        statusDiv.innerText = `🤖 正在前往巡检点 ${i + 1}/${patrolPoints.length}`;
        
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
            // 如果顺利到达
            if (isAutoPatrolling && robot.x === target.x && robot.y === target.y) {
                normalChecked++; 
                statusDiv.innerText = `✅ 已到达巡检点 ${i + 1}，正在前往下一个...`;
                await sleep(500);
            }
        } else {
            // 不可达（故障点）
            faultCount++; 
            statusDiv.innerText = `⚠️ 目标点 (${target.x}, ${target.y}) 不可达，记录为故障点，跳过！`;
            statusDiv.style.color = "red";
            await sleep(1500);
            statusDiv.style.color = "blue";
        }
    }

    // 【新增】3. 巡检完毕后，自动返回起点
    if (isAutoPatrolling && (robot.x !== startX || robot.y !== startY)) {
        statusDiv.innerText = "🏠 巡检完毕，正在自动返回起点...";
        statusDiv.style.color = "orange";
        
        const returnPath = findPath(robot.x, robot.y, startX, startY);
        if (returnPath.length > 0) {
            for (let j = 1; j < returnPath.length; j++) {
                if (!isAutoPatrolling) break;
                const nextStep = returnPath[j];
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
        }
        await sleep(500); // 到达后停顿一下
    }

    // 4. 打印最终报告
    statusDiv.innerHTML = `🎉 巡检任务结束！<br>共规划 ${patrolPoints.length} 个点位：成功打卡 <span style="color:green; font-size: 20px;">${normalChecked}</span> 个，发现 <span style="color:red; font-size: 20px;">${faultCount}</span> 个故障点。<br><span style="color:blue;">🏠 机器人已自动返航回到起点 (${startX}, ${startY})。</span>`;
    statusDiv.style.color = "#333";
    
    // 5. 恢复状态
    isAutoPatrolling = false;
    btnAuto.disabled = false;
    btnAuto.innerText = "🤖 开始自动巡检";
}
// BFS 寻路算法
function findPath(startX, startY, targetX, targetY) {
    const queue = [{ x: startX, y: startY, path: [{ x: startX, y: startY }] }];
    const visited = new Set();
    visited.add(`${startX},${startY}`);

    const directions = [
        { dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }
    ];

    while (queue.length > 0) {
        const current = queue.shift();
        if (current.x === targetX && current.y === targetY) return current.path;

        for (let dir of directions) {
            const nx = current.x + dir.dx;
            const ny = current.y + dir.dy;

            if (nx < 0 || nx >= mapData[0].length || ny < 0 || ny >= mapData.length) continue;
            if (mapData[ny][nx] === 1) continue;
            if (visited.has(`${nx},${ny}`)) continue;

            visited.add(`${nx},${ny}`);
            queue.push({ x: nx, y: ny, path: [...current.path, { x: nx, y: ny }] });
        }
    }
    return []; 
}

function stopAutoPatrol() {
    isAutoPatrolling = false;
    btnAuto.disabled = false;
    btnAuto.innerText = "🤖 开始自动巡检";
}

// 设置起点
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

// 鼠标点击添加巡检点
canvas.addEventListener('click', async (e) => {
    if (isAutoPatrolling) return;
    
    const rect = canvas.getBoundingClientRect();
    const gridX = Math.floor((e.clientX - rect.left) / cellSize);
    const gridY = Math.floor((e.clientY - rect.top) / cellSize);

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
        draw(); 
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
        draw();
        statusDiv.innerText = "🗑️ 巡检点已清空";
        statusDiv.style.color = "gray";
    }
}

init();