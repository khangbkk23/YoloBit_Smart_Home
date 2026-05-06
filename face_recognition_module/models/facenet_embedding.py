# face_recognition_module/models/facenet_embedding.py
import torch.nn as nn
import torch.nn.functional as F
from facenet_pytorch import InceptionResnetV1

class FaceNetEmbedding(nn.Module):
    def __init__(self, pretrained=True, normalize=True):
        super().__init__()
        self.backbone = InceptionResnetV1(
            pretrained='vggface2' if pretrained else None,
            classify=False
        )
        self.normalize = normalize

    def forward(self, x):
        emb = self.backbone(x)
        
        if self.normalize:
            emb = F.normalize(emb, p=2, dim=1)
            
        return emb