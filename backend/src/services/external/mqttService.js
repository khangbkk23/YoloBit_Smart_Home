// Kết nối với MQTT broker
const mqtt = require('mqtt');

// Ví dụ: kết nối HiveMQ hoặc local Mosquitto
// const client = mqtt.connect('mqtt://broker.hivemq.com');

// client.on('connect', () => {
//   client.subscribe('yolohome/sensors');
// });

// client.on('message', (topic, message) => {
//   // Parse JSON, rồi lưu thẳng vào Database 
//   console.log('Nhận data từ MQTT: ', message.toString());
// });
