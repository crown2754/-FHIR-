# 護病對話轉護理紀錄展示頁 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增獨立頁 `nursing.html`，播放附圖四句護病對話語音與逐字稿，播完後整理成結構化護理紀錄。

**Architecture:** 純前端靜態頁。`nursing.js` 以播放狀態機驅動聊天室打字、Web Speech API 語音、AI 整理動畫與右側紀錄面板。不修改現有 `index.html`、`app.js`、`style.css`。

**Tech Stack:** HTML、CSS、原生 JavaScript、瀏覽器 `speechSynthesis`。無需建置。

## Global Constraints

- 新增獨立頁面 `nursing.html`（搭配必要的 CSS / JS）。
- 現有 `index.html` 糖尿病回診展示維持不動。
- 對話內容固定使用附圖四句，不提供編輯或新增對話。
- 語音使用瀏覽器語音合成（Web Speech API），不依賴錄音檔。
- 開啟 `nursing.html` 即可展示，不需安裝或建置。
- 無中文語音時提示「目前裝置無法播放語音」，流程不中斷。
- 教學展示；非正式病歷。

## File Structure

- Create: `nursing.html` — 頁面骨架、左右欄、控制按鈕、底部圖說
- Create: `nursing.css` — 對齊附圖的淺色醫療展示樣式
- Create: `nursing.js` — 腳本資料、語音、打字、狀態機、紀錄揭示
- Do not modify: `index.html`, `app.js`, `style.css`

---

### Task 1: 頁面骨架與樣式

**Files:**
- Create: `nursing.html`
- Create: `nursing.css`

**Interfaces:**
- Produces: DOM ids `playBtn`, `pauseBtn`, `replayBtn`, `chatBody`, `voiceHint`, `aiStatus`, `recordPanel`, `recordVitals`, `recordFlow`, `recordCare`

- [ ] **Step 1: 建立 nursing.html 骨架**

頁面含左欄聊天室、中間播放控制與 AI 狀態、右欄三塊紀錄容器、底部圖說。按鈕初始：播放可用，暫停與重播停用。

- [ ] **Step 2: 建立 nursing.css**

淺色背景、左藍右青標題列、病患粉紅氣泡、護理師藍色氣泡、生命徵象／作業流程／照護建議三色區塊。窄螢幕改為上下排列。

- [ ] **Step 3: 用瀏覽器開啟 nursing.html 確認初始畫面**

Expected: 左欄空聊天室、右欄等待整理、現有 index.html 不受影響。

---

### Task 2: 腳本資料與聊天打字

**Files:**
- Create: `nursing.js`

**Interfaces:**
- Produces:
  - `DIALOGUE` 四句：`{ role: 'patient'|'nurse', speakerLabel, text }`
  - `RECORD` 三塊固定內容
  - `appendTypingBubble(line)` 回傳 Promise，完成該句打字

- [ ] **Step 1: 寫入與規格完全一致的 DIALOGUE 與 RECORD 常數**

四句逐字稿與三塊護理紀錄文字必須與規格逐字相符。

- [ ] **Step 2: 實作聊天氣泡與打字顯示**

病患左側粉紅、護理師藍色。打字期間只顯示目前已出現的字。

- [ ] **Step 3: 暫時以按鈕觸發四句打字，確認角色與文字**

---

### Task 3: 語音播放、暫停、重播

**Files:**
- Modify: `nursing.js`
- Modify: `nursing.html`

**Interfaces:**
- Consumes: `DIALOGUE`, `appendTypingBubble`
- Produces: `startPlayback()`, `pausePlayback()`, `resumePlayback()`, `resetPlayback()`
- State: `idle | playing | paused | organizing | done`

- [ ] **Step 1: 偵測中文語音**

`speechSynthesis.getVoices()` 選 `zh-TW` / `zh-HK` / `zh-CN` / `zh`。沒有可用語音時顯示「目前裝置無法播放語音」，改以計時打字。

- [ ] **Step 2: 一句唸完才下一句**

有語音時 `utterance.onend` 後才進入下一句。打字與語音同時開始。播放中再按播放忽略。

- [ ] **Step 3: 暫停、繼續、重播**

暫停：`speechSynthesis.cancel()`，停在當前進度。繼續：該句重唸後接續。重播：取消語音、清空聊天、收起紀錄、回到 idle。

- [ ] **Step 4: 瀏覽器實測播放與重播**

---

### Task 4: AI 整理與護理紀錄揭示

**Files:**
- Modify: `nursing.js`
- Modify: `nursing.css`

**Interfaces:**
- Consumes: 對話全部完成事件
- Produces: 依序顯示 `#recordVitals`、`#recordFlow`、`#recordCare`

- [ ] **Step 1: 四句完成後進入 organizing**

中間顯示「生成式 AI 自動整理」與處理動畫，約 1.6 秒。

- [ ] **Step 2: 三塊紀錄依序出現**

內容：

- 奶奶：BP 144/58 mmHg、HR 77 bpm、BT 36.2 → 36.5 °C
- 爺爺：BP 133/72 mmHg、HR 84 bpm、目前無不適主訴
- 已完成疫苗接種，無不良反應
- 建議持續追蹤後續疫苗時程
- 持續監測血壓、心跳與體溫變化
- 留意如出現不適症狀，建議盡速就醫
- 維持規律用藥與居家照護措施

- [ ] **Step 3: 完成後可重播；重新整理回到起始**

---

### Task 5: 驗收

- [ ] 打開 `nursing.html` 即可展示
- [ ] 四句對話角色與文字正確
- [ ] 有語音則播音，無語音仍顯示逐字稿
- [ ] 右側三塊紀錄內容正確
- [ ] 重播可再跑一次
- [ ] `index.html` 仍可開啟

## Spec coverage

- 新頁與保留舊頁：Task 1、Task 5
- 四句逐字稿與角色：Task 2
- TTS、暫停、無語音：Task 3
- AI 整理與三塊紀錄：Task 4
- 驗收六項：Task 5
