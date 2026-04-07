import torch.nn as nn
from facenet_pytorch import InceptionResnetV1

def get_facenet(num_classes, fine_tune=True):
    model = InceptionResnetV1(pretrained='vggface2', classify=True, num_classes=num_classes)
    for param in model.parameters():
        param.requires_grad = False
    for param in model.logits.parameters():
        param.requires_grad = True

    print("Building model: facenet (Backbone frozen, Head trainable)")
    return model