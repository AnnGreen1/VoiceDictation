# 语音听写工具封装

基于讯飞开放平台语音听写API封装的工具类，方便在Vue、React等项目中直接使用。

## 前置步骤

1. 将 `iat-js-demo/dist` 目录下的 `processor.worker.js`、`processor.worklet.js` 复制到项目的静态资源目录中，确保可以通过浏览器访问
2. 在HTML中引入依赖：

```html
<!-- 引入CryptoJS用于签名 -->
<script src="path/to/crypto-js.js"></script>
<!-- 引入RecorderManager -->
<script src="path/to/index.umd.js"></script>
<!-- 引入封装的语音听写工具 -->
<script src="path/to/speech-recognition.js"></script>
```

## 使用方法

### 基本用法

```js
// 创建语音听写实例
const speechRecognition = new SpeechRecognition({
  appId: 'your_app_id',
  apiKey: 'your_api_key',
  apiSecret: 'your_api_secret',
  processorPath: '/path/to/dist', // processor.worker.js所在目录
  onResult: (result) => {
    console.log('识别结果:', result.text);
    if (result.isFinal) {
      console.log('识别完成');
    }
  },
  onError: (error) => {
    console.error('错误:', error);
  },
  onStatusChange: (status) => {
    console.log('状态变化:', status);
  }
});

// 开始录音
speechRecognition.start();

// 停止录音（可在按钮点击等事件中调用）
// speechRecognition.stop();
```

### 在Vue项目中使用

```vue
<template>
  <div>
    <button @click="startRecognition" :disabled="status === 'OPEN'">开始录音</button>
    <button @click="stopRecognition" :disabled="status !== 'OPEN'">停止录音</button>
    <div>{{ result }}</div>
  </div>
</template>

<script>
import SpeechRecognition from './path/to/speech-recognition';

export default {
  data() {
    return {
      result: '',
      status: 'UNDEFINED',
      speechRecognition: null
    };
  },
  mounted() {
    this.speechRecognition = new SpeechRecognition({
      appId: 'your_app_id',
      apiKey: 'your_api_key',
      apiSecret: 'your_api_secret',
      processorPath: '/dist',
      onResult: (res) => {
        this.result = res.text;
      },
      onError: (error) => {
        console.error(error);
      },
      onStatusChange: (status) => {
        this.status = status;
      }
    });
  },
  methods: {
    startRecognition() {
      this.speechRecognition.start();
    },
    stopRecognition() {
      this.speechRecognition.stop();
    }
  }
};
</script>
```

### 在React项目中使用

```jsx
import { useState, useEffect, useRef } from 'react';
import SpeechRecognition from './path/to/speech-recognition';

function SpeechRecognitionDemo() {
  const [result, setResult] = useState('');
  const [status, setStatus] = useState('UNDEFINED');
  const speechRef = useRef(null);

  useEffect(() => {
    speechRef.current = new SpeechRecognition({
      appId: 'your_app_id',
      apiKey: 'your_api_key',
      apiSecret: 'your_api_secret',
      processorPath: '/dist',
      onResult: (res) => {
        setResult(res.text);
      },
      onError: (error) => {
        console.error(error);
      },
      onStatusChange: (status) => {
        setStatus(status);
      }
    });

    return () => {
      if (speechRef.current) {
        speechRef.current.close();
      }
    };
  }, []);

  const startRecognition = () => {
    speechRef.current.start();
  };

  const stopRecognition = () => {
    speechRef.current.stop();
  };

  return (
    <div>
      <button onClick={startRecognition} disabled={status === 'OPEN'}>
        开始录音
      </button>
      <button onClick={stopRecognition} disabled={status !== 'OPEN'}>
        停止录音
      </button>
      <div>{result}</div>
    </div>
  );
}

export default SpeechRecognitionDemo;
```

## API

### 构造函数参数

| 参数             | 类型       | 必填 | 默认值      | 说明                   |
| -------------- | -------- | -- | -------- | -------------------- |
| appId          | string   | 是  | -        | 讯飞开放平台应用ID           |
| apiKey         | string   | 是  | -        | API Key              |
| apiSecret      | string   | 是  | -        | API Secret           |
| processorPath  | string   | 否  | /dist    | RecorderManager处理器路径 |
| language       | string   | 否  | zh\_cn   | 语言类型                 |
| domain         | string   | 否  | iat      | 应用领域                 |
| accent         | string   | 否  | mandarin | 方言                   |
| vadEos         | number   | 否  | 5000     | 语音端点检测超时时间(ms)       |
| dwa            | string   | 否  | wpgs     | 动态修正功能               |
| onResult       | function | 否  | -        | 识别结果回调               |
| onError        | function | 否  | -        | 错误回调                 |
| onStatusChange | function | 否  | -        | 状态变化回调               |

### 方法

| 方法                 | 说明       |
| ------------------ | -------- |
| start()            | 开始录音识别   |
| stop()             | 停止录音     |
| close()            | 关闭连接     |
| getStatus()        | 获取当前状态   |
| getResult()        | 获取当前识别结果 |
| setConfig(options) | 动态修改配置   |

### 状态值

| 状态         | 说明         |
| ---------- | ---------- |
| UNDEFINED  | 未定义状态      |
| CONNECTING | 正在建立连接     |
| OPEN       | 连接已打开，正在录音 |
| CLOSING    | 正在关闭连接     |
| CLOSED     | 连接已关闭      |

### onResult回调参数

| 参数      | 类型      | 说明      |
| ------- | ------- | ------- |
| text    | string  | 识别出的文本  |
| isFinal | boolean | 是否为最终结果 |
| raw     | object  | 原始返回数据  |

## 注意事项

1. 浏览器录音权限需要在 localhost、127.0.0.1 或 https 下才能正常工作
2. 需要提前在讯飞开放平台创建应用并获取APPID、API\_KEY、API\_SECRET
3. 需要开通语音听写服务并配置相关参数

