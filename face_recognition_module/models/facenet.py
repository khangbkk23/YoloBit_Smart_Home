# face_recognition_module/models/facenet.py
import torch.nn as nn
from facenet_pytorch import InceptionResnetV1

def get_facenet(num_classes, fine_tune=True):
    model = InceptionResnetV1(
        pretrained='vggface2',
        classify=True,
        num_classes=num_classes
    )

    for param in model.parameters():
        param.requires_grad = False

    model.eval()
    in_features = model.logits.in_features

    model.logits = nn.Sequential(
        nn.BatchNorm1d(in_features),
        nn.Dropout(0.4),
        nn.Linear(in_features, num_classes)
    )

    for param in model.logits.parameters():
        param.requires_grad = True

    return model