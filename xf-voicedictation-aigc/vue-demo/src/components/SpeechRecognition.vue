<template>
  <div class="speech-container">
    <div class="config-section">
      <h3>配置参数</h3>
      <div class="config-group">
        <label for="appId">APPID</label>
        <input v-model="appId" type="text" placeholder="请输入APPID" />
      </div>
      <div class="config-group">
        <label for="apiKey">API_KEY</label>
        <input v-model="apiKey" type="text" placeholder="请输入API_KEY" />
      </div>
      <div class="config-group">
        <label for="apiSecret">API_SECRET</label>
        <input v-model="apiSecret" type="text" placeholder="请输入API_SECRET" />
      </div>
    </div>

    <div class="btn-group">
      <button class="btn-start" @click="startRecognition" :disabled="status === 'CONNECTING' || status === 'OPEN'">
        🎤 开始录音
      </button>
      <button class="btn-stop" @click="stopRecognition" :disabled="status !== 'OPEN'">
        ⏹️ 停止录音
      </button>
    </div>

    <div class="status-section">
      <span :class="['status-badge', `status-${status.toLowerCase()}`]">
        {{ statusDisplay }}
      </span>
    </div>

    <div class="result-section">
      <h3>识别结果</h3>
      <div class="result-text">{{ result || '识别结果将显示在这里...' }}</div>
    </div>

    <div class="tips">
      <strong>提示：</strong>请先在上方输入讯飞开放平台的APPID、API_KEY和API_SECRET。浏览器需要在localhost、127.0.0.1或HTTPS环境下才能正常使用麦克风。
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue';
import SpeechRecognitionUtil from '../utils/speech-recognition';

const appId = ref('');
const apiKey = ref('');
const apiSecret = ref('');
const status = ref('UNDEFINED');
const result = ref('');

let speechRecognition = null;

const statusMap = {
  'UNDEFINED': '未开始',
  'CONNECTING': '连接中...',
  'OPEN': '录音中...',
  'CLOSING': '关闭中...',
  'CLOSED': '已关闭'
};

const statusDisplay = computed(() => statusMap[status.value] || status.value);

const startRecognition = () => {
  if (!appId.value || !apiKey.value || !apiSecret.value) {
    alert('请先填写APPID、API_KEY和API_SECRET');
    return;
  }
  
  result.value = '';
  
  if (speechRecognition) {
    speechRecognition.close();
  }

  speechRecognition = new SpeechRecognitionUtil({
    appId: appId.value,
    apiKey: apiKey.value,
    apiSecret: apiSecret.value,
    processorPath: '/dist',
    onResult: (res) => {
      result.value = res.text;
    },
    onError: (error) => {
      alert('识别错误: ' + error.message);
      console.error(error);
    },
    onStatusChange: (newStatus) => {
      status.value = newStatus;
    }
  });

  speechRecognition.start();
};

const stopRecognition = () => {
  if (speechRecognition) {
    speechRecognition.stop();
  }
};

onUnmounted(() => {
  if (speechRecognition) {
    speechRecognition.close();
  }
});
</script>

<style scoped>
.speech-container {
  max-width: 600px;
  margin: 0 auto;
  padding: 40px;
  background: white;
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.1);
}

.config-section {
  background: #f8f9fa;
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 30px;
}

.config-section h3 {
  color: #555;
  margin-bottom: 15px;
  font-size: 16px;
}

.config-group {
  display: flex;
  flex-direction: column;
  margin-bottom: 12px;
}

.config-group label {
  font-size: 14px;
  color: #666;
  margin-bottom: 5px;
}

.config-group input {
  padding: 10px 15px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 14px;
  transition: border-color 0.3s;
}

.config-group input:focus {
  outline: none;
  border-color: #667eea;
}

.btn-group {
  display: flex;
  gap: 15px;
  margin-bottom: 30px;
}

button {
  flex: 1;
  padding: 15px 30px;
  border: none;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
}

.btn-start {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-start:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 5px 20px rgba(102, 126, 234, 0.4);
}

.btn-stop {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  color: white;
}

.btn-stop:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 5px 20px rgba(245, 87, 108, 0.4);
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none !important;
}

.status-section {
  text-align: center;
  margin-bottom: 20px;
}

.status-badge {
  display: inline-block;
  padding: 8px 20px;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 600;
}

.status-undefined, .status-closed {
  background: #e9ecef;
  color: #6c757d;
}

.status-connecting {
  background: #fff3cd;
  color: #856404;
}

.status-open {
  background: #d4edda;
  color: #155724;
}

.status-closing {
  background: #f8d7da;
  color: #721c24;
}

.result-section {
  background: #f8f9fa;
  border-radius: 12px;
  padding: 20px;
}

.result-section h3 {
  color: #555;
  margin-bottom: 15px;
  font-size: 16px;
}

.result-text {
  min-height: 100px;
  padding: 15px;
  background: white;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 16px;
  line-height: 1.6;
  color: #333;
  white-space: pre-wrap;
  word-break: break-all;
}

.tips {
  margin-top: 20px;
  padding: 15px;
  background: #e7f3ff;
  border-left: 4px solid #2196F3;
  border-radius: 0 8px 8px 0;
  font-size: 14px;
  color: #1976D2;
}
</style>