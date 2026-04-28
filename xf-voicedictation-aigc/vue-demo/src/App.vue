<script setup>
import SpeechRecognition from './components/SpeechRecognition.vue'
</script>

<template>
  <div class="app">
    <h1>🎤 Vue + 讯飞语音听写 Demo</h1>
    <SpeechRecognition />
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

h1 {
  color: white;
  margin-bottom: 30px;
  font-size: 28px;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
}
</style>