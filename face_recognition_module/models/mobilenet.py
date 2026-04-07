import torch.nn as nn
from torchvision import models

def get_mobilenet(num_classes, fine_tune=True):
    weights = models.MobileNet_V3_Small_Weights.DEFAULT
    model = models.mobilenet_v3_small(weights=weights)

    for param in model.features.parameters():
        param.requires_grad = False

    in_features = model.classifier[3].in_features
    model.classifier[3] = nn.Sequential(
        nn.Linear(in_features, 512),
        nn.Hardswish(),
        nn.Dropout(0.2),
        nn.Linear(512, num_classes),
    )
    
    for param in model.classifier.parameters():
        param.requires_grad = True  
        
    print("Building model: mobilenet_v3_small (Backbone frozen, Head trainable)")
    return model