// Dịch vụ gọi sang Microservice Python (AI) qua axios
const axios = require('axios');

exports.analyze = async (sensorData) => {
  try {
    const AI_URL = process.env.AI_SERVICE_URL;
    const response = await axios.post(`${AI_URL}/predict`, { data: sensorData });
    return response.data;
  } catch (error) {
    console.error("Lỗi gọi AI Service:", error.message);
    return null;
  }
};
