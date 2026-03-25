// 全域狀態
let globalZhDict = {};
let isLoading = true;
let currentAngle = 0; // 3D 旋轉角度
let isDragging = false;
let startX = 0;
let previousAngle = 0;
let playerData = null;
let opponentData = null;

const TOTAL_POKEMON = 1025;

// DOM 元素
const drawBtn = document.getElementById('draw-btn');
const statusText = document.getElementById('status-text');
const carousel = document.getElementById('carousel');
const selectionPhase = document.getElementById('selection-phase');
const battlePhase = document.getElementById('battle-phase');
const battleLog = document.getElementById('battle-log');

// 【1. 核心資料與 GraphQL 預載入】
async function initGame() {
    try {
        const query = `
        query {
          pokemon_v2_pokemonspeciesname(where: {language_id: {_in: [4, 12]}, pokemon_species_id: {_lte: 1025}}) {
            pokemon_species_id
            name
            language_id
          }
        }
        `;

        const response = await fetch('https://beta.pokeapi.co/graphql/v1beta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });

        const result = await response.json();
        const names = result.data.pokemon_v2_pokemonspeciesname;

        // 整理字典 (優先保留 language_id = 4 繁體中文)
        names.forEach(item => {
            const id = item.pokemon_species_id;
            if (!globalZhDict[id] || item.language_id === 4) {
                globalZhDict[id] = item.name;
            }
        });

        isLoading = false;
        drawBtn.disabled = false;
        statusText.innerText = '圖鑑加載完成！請點擊抽取卡牌。';

    } catch (error) {
        console.error("GraphQL 載入失敗:", error);
        statusText.innerText = '圖鑑加載失敗，請重整頁面。';
        statusText.style.color = '#ff5252';
    }
}

window.onload = initGame;

// 輔助函式：取得寶可夢詳細資料
async function fetchPokemonData(id) {
    const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
    const data = await res.json();
    
    // 取得基礎數值
    const hpBase = data.stats.find(s => s.stat.name === 'hp').base_stat;
    const attackBase = data.stats.find(s => s.stat.name === 'attack').base_stat;
    const types = data.types.map(t => t.type.name);
    
    return {
        id: data.id,
        engName: data.name.charAt(0).toUpperCase() + data.name.slice(1),
        zhName: globalZhDict[data.id] || "未知寶可夢",
        image: data.sprites.other['official-artwork'].front_default || data.sprites.front_default,
        types: types,
        hp: hpBase * 3, // 依照需求：HP = 原數值 * 3
        maxHp: hpBase * 3,
        attack: attackBase
    };
}

// 【2. 第一階段：抽卡與 3D 旋轉】
drawBtn.addEventListener('click', async () => {
    drawBtn.disabled = true;
    statusText.innerText = '正在感應屬性不同的寶可夢...';
    carousel.innerHTML = '';
    
    // 切換回選卡畫面
    selectionPhase.style.display = 'flex';
    battlePhase.style.display = 'none';
    
    const drawnCards = [];
    const usedTypes = new Set();

    // 隨機抽取 5 隻，且「屬性絕不重複」
    while (drawnCards.length < 5) {
        const randomId = Math.floor(Math.random() * TOTAL_POKEMON) + 1;
        const pkm = await fetchPokemonData(randomId);
        
        // 檢查屬性是否與已抽出的卡牌重複
        const hasOverlap = pkm.types.some(type => usedTypes.has(type));
        
        if (!hasOverlap) {
            drawnCards.push(pkm);
            pkm.types.forEach(type => usedTypes.add(type));
        }
    }

    renderCarousel(drawnCards);
    statusText.innerText = '左右拖曳旋轉舞台，選擇出戰的寶可夢！';
});

// 渲染 3D 旋轉木馬
function renderCarousel(cards) {
    const total = cards.length;
    const theta = 360 / total;
    const radius = 220; // translateZ 的距離

    cards.forEach((card, index) => {
        const cardEl = document.createElement('div');
        cardEl.className = 'card';
        // 3D 排列：依據索引計算角度並往外推
        cardEl.style.transform = `rotateY(${index * theta}deg) translateZ(${radius}px)`;
        
        cardEl.innerHTML = `
            <img src="${card.image}" alt="${card.zhName}" draggable="false">
            <div class="card-title">${card.zhName}</div>
            <div class="card-eng">${card.engName}</div>
            <div class="card-types">${card.types.join(' / ')}</div>
            <div class="card-stats">
                <span>❤️ HP: ${card.hp}</span>
                <span>⚔️ ATK: ${card.attack}</span>
            </div>
            <button class="select-btn">選擇出戰</button>
        `;

        // 綁定選擇事件
        const btn = cardEl.querySelector('.select-btn');
        btn.addEventListener('click', () => startBattlePhase(card));
        cardEl.addEventListener('touchstart', (e) => e.stopPropagation()); // 避免點擊被當作拖曳

        carousel.appendChild(cardEl);
    });

    currentAngle = 0;
    updateCarousel();
}

// --- 跨裝置滑動支援 (Mouse & Touch) ---
function handleStart(x) {
    isDragging = true;
    startX = x;
    previousAngle = currentAngle;
    carousel.style.transition = 'none'; // 拖曳時移除延遲
}

function handleMove(x) {
    if (!isDragging) return;
    const deltaX = x - startX;
    // 調整靈敏度 (乘數)
    currentAngle = previousAngle + deltaX * 0.5;
    updateCarousel();
}

function handleEnd() {
    isDragging = false;
    carousel.style.transition = 'transform 0.3s ease-out'; // 放開時平滑停止
}

// 綁定滑鼠事件
document.querySelector('.scene').addEventListener('mousedown', (e) => handleStart(e.pageX));
window.addEventListener('mousemove', (e) => handleMove(e.pageX));
window.addEventListener('mouseup', handleEnd);

// 綁定觸控事件
document.querySelector('.scene').addEventListener('touchstart', (e) => handleStart(e.touches[0].pageX), {passive: true});
window.addEventListener('touchmove', (e) => handleMove(e.touches[0].pageX), {passive: true});
window.addEventListener('touchend', handleEnd);

function updateCarousel() {
    carousel.style.transform = `rotateY(${currentAngle}deg)`;
}

// 【3. 第二階段：戰鬥與文字紀錄】
async function startBattlePhase(playerCard) {
    playerData = playerCard;
    
    // 隱藏選卡，顯示戰鬥
    selectionPhase.style.display = 'none';
    battlePhase.style.display = 'flex';
    statusText.innerText = '正在尋找對手...';
    drawBtn.disabled = true; // 戰鬥中鎖死按鈕

    // 清空戰鬥紀錄
    battleLog.innerHTML = '';
    
    // 隨機抽對手
    const randomId = Math.floor(Math.random() * TOTAL_POKEMON) + 1;
    opponentData = await fetchPokemonData(randomId);

    // 渲染卡牌到戰鬥桌面
    renderBattleCard(document.getElementById('player-container'), playerData, '玩家');
    renderBattleCard(document.getElementById('opponent-container'), opponentData, '對手');

    statusText.innerText = '戰鬥開始！';
    
    // 啟動回合制邏輯
    await executeBattle();
}

// 將卡牌渲染到戰鬥區塊中 (借用剛剛的 CSS 類別，但移除 3D 定位)
function renderBattleCard(container, data, label) {
    container.innerHTML = `
        <div class="card" style="position:relative; left:0; top:0; transform:none; cursor:default;">
            <div style="position:absolute; top:-15px; background:${label === '玩家' ? '#4caf50' : '#ff5252'}; padding:2px 10px; border-radius:5px; font-size:12px; font-weight:bold;">${label}</div>
            <img src="${data.image}" alt="${data.zhName}" draggable="false">
            <div class="card-title">${data.zhName}</div>
            <div class="card-stats" style="margin-top:auto;">
                <span id="${label === '玩家' ? 'p-hp' : 'o-hp'}">❤️ HP: ${data.hp}</span>
                <span>⚔️ ATK: ${data.attack}</span>
            </div>
        </div>
    `;
}

// 輔助函式：暫停 (製造文字輸出的停頓感)
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// 新增戰鬥紀錄
function addLog(text, type = '') {
    const div = document.createElement('div');
    div.className = `log-entry ${type}`;
    div.innerText = `[系統] ${text}`;
    battleLog.appendChild(div);
    // 自動捲動到底部
    battleLog.scrollTop = battleLog.scrollHeight;
}

// 回合制戰鬥邏輯
async function executeBattle() {
    addLog(`野生 ${opponentData.zhName} 出現了！`, 'system');
    await sleep(800);
    addLog(`去吧！${playerData.zhName}！`, 'system');
    await sleep(1000);

    let round = 1;

    // 只要雙方 HP > 0 就持續互毆
    while (playerData.hp > 0 && opponentData.hp > 0) {
        addLog(`--- 第 ${round} 回合 ---`, 'system');
        await sleep(800);

        // 玩家攻擊 (加入亂數浮動 0.85 ~ 1.15)
        let pDmg = Math.floor(playerData.attack * (0.85 + Math.random() * 0.3));
        opponentData.hp = Math.max(0, opponentData.hp - pDmg);
        document.getElementById('o-hp').innerText = `❤️ HP: ${opponentData.hp}`;
        addLog(`${playerData.zhName} 使出攻擊，造成了 ${pDmg} 點傷害！`, 'damage');
        
        await sleep(800);
        if (opponentData.hp <= 0) break; // 若對手死亡則跳出

        // 對手攻擊
        let oDmg = Math.floor(opponentData.attack * (0.85 + Math.random() * 0.3));
        playerData.hp = Math.max(0, playerData.hp - oDmg);
        document.getElementById('p-hp').innerText = `❤️ HP: ${playerData.hp}`;
        addLog(`${opponentData.zhName} 使出反擊，造成了 ${oDmg} 點傷害！`, 'damage');
        
        await sleep(1000);
        round++;
    }

    // 判定勝負
    addLog(`--- 戰鬥結束 ---`, 'system');
    await sleep(800);
    if (playerData.hp > 0) {
        addLog(`太棒了！${playerData.zhName} 獲得了勝利！🎉`, 'system');
        statusText.innerText = '戰鬥勝利！可以重新抽卡。';
    } else {
        addLog(`眼前一黑，${playerData.zhName} 倒下了... 😢`, 'damage');
        statusText.innerText = '戰鬥失敗。請重新抽卡挑戰。';
    }

    // 解鎖抽卡按鈕
    drawBtn.disabled = false;
}