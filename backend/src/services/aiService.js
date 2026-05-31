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
