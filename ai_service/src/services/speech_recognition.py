import pickle
import os

# File thực hiện logic xử lý dữ liệu và chạy model ML
def predict_logic(data):
    """
    Demo hàm nhận vào dữ liệu list sensor (từ Nodejs),
    xử lý preprocessing và gọi model.predict()
    """
    if not data:
        return "không đủ dữ liệu"
        
    # Giả định load model:
    # model_path = os.path.join(os.path.dirname(__file__), '../models/ml_model.pkl')
    # model = pickle.load(open(model_path, 'rb'))
    # result = model.predict([data])
    
    # Mock logic:
    return "Phát hiện người -> yêu cầu bật đèn"
