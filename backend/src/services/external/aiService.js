// Dịch vụ gọi sang Microservice Python (AI) qua axios
const axios = require('axios');
const FormData = require('form-data');

exports.analyze = async (sensorData) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL;
    const response = await axios.post(`${AI_URL}/`, { data: sensorData });
    return response.data;
  } catch (error) {
    console.error("Lỗi gọi AI Service:", error.message);
    return null;
  }
};

exports.recognizeFace = async (fileBuffer, originalname) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const form = new FormData();
    // FormData requires a filename string when appending a buffer
    form.append('file', fileBuffer, { filename: originalname || 'webcam.jpg' });
    
    console.log(`--- DEBUG: Sending to AI Service (${AI_URL}/api/v1/face/recognize), Buffer size: ${fileBuffer.length} bytes`);
    const response = await axios.post(`${AI_URL}/api/v1/face/recognize`, form, {
      headers: {
        ...form.getHeaders()
      }
    });
    return response.data;
  } catch (error) {
    console.error("Lỗi chuyển tiếp ảnh tới AI Service:", error.message);
    throw error;
  }
};

exports.enrollVoice = async (speaker_id, fileBuffer, originalname) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const form = new FormData();
    form.append('file', fileBuffer, { filename: originalname || 'voice.webm', contentType: 'audio/webm' });

    console.log(`--- DEBUG: Enrolling voice for '${speaker_id}' (${AI_URL}/api/v1/speaker/enroll), Buffer: ${fileBuffer.length} bytes`);
    const response = await axios.post(`${AI_URL}/api/v1/speaker/enroll?speaker_id=${encodeURIComponent(speaker_id)}`, form, {
      headers: { ...form.getHeaders() },
      timeout: 120000,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error("Lỗi enroll giọng nói tới AI Service:", detail);
    throw new Error(detail);
  }
};
exports.recognizeVoice = async (fileBuffer, originalname) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const form = new FormData();
    form.append('file', fileBuffer, { filename: originalname || 'voice.webm', contentType: 'audio/webm' });

    console.log(`--- DEBUG: Voice pipeline (${AI_URL}/api/v1/speaker/pipeline), Buffer: ${fileBuffer.length} bytes`);
    const response = await axios.post(`${AI_URL}/api/v1/speaker/pipeline`, form, {
      headers: { ...form.getHeaders() },
      timeout: 120000,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error("Lỗi pipeline giọng nói tới AI Service:", detail);
    throw new Error(detail);
  }
};

exports.registerFace = async (full_name, fileBuffers) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const form = new FormData();
    form.append('full_name', full_name);
    
    fileBuffers.forEach((buffer, index) => {
      form.append('files', buffer, { filename: `image_${index}.jpg` });
    });

    console.log(`--- DEBUG: Registering face for '${full_name}' (${AI_URL}/api/v1/face/register), Images: ${fileBuffers.length}`);
    const response = await axios.post(`${AI_URL}/api/v1/face/register`, form, {
      headers: { ...form.getHeaders() },
      timeout: 30000,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail || error.message;
    console.error("Lỗi đăng ký khuôn mặt tới AI Service:", detail);
    throw new Error(detail);
  }
};