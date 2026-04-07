import torch.nn as nn
from torchvision import models

def get_efficientnet(num_classes, fine_tune=True, variant='b0'):
    if variant == 'b2':
        model = models.efficientnet_b2(weights=models.EfficientNet_B2_Weights.IMAGENET1K_V1, stochastic_depth_prob=0.2)
    elif variant == 'b3':
        weights = models.EfficientNet_B3_Weights.IMAGENET1K_V1
        model = models.efficientnet_b3(weights=weights, stochastic_depth_prob=0.2)
    else:
        raise ValueError("Only b2 and b3 are supported")

    for param in model.features.parameters():
        param.requires_grad = fine_tune

    in_features = model.classifier[1].in_features
    model.classifier = nn.Sequential(
        nn.Dropout(0.4, inplace=True),
        nn.Linear(in_features, 512),
        nn.BatchNorm1d(512),
        nn.SiLU(inplace=True),
        nn.Linear(512, num_classes),
    )

    return model