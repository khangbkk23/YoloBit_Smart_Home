import os
import torch
from torchvision import datasets, transforms
from torch.utils.data import DataLoader, WeightedRandomSampler
import numpy as np

def get_dataloaders(cfg):
    data_dir = cfg['data']['out_dir']
    batch_size = cfg['train']['batch_size']
    num_workers = cfg['train']['num_workers']
    img_size = cfg['data']['img_size']

    tfms = {
        'train': transforms.Compose([
            transforms.RandomResizedCrop(img_size, scale=(0.9, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomRotation(15),
            transforms.ColorJitter(brightness=0.4, contrast=0.3, saturation=0.3, hue=0.05), 
            transforms.GaussianBlur(kernel_size=(5, 9), sigma=(0.1, 5.)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]),
        'val': transforms.Compose([
            transforms.Resize((img_size, img_size)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
        ]),
        'test': transforms.Compose([
            transforms.Resize((img_size, img_size)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
        ]),
    }

    splits = ['train', 'val', 'test']
    img_ds = {x: datasets.ImageFolder(os.path.join(data_dir, x), tfms[x]) for x in splits}
    
    classes = img_ds['train'].classes

    class_counts = np.bincount(img_ds['train'].targets)
    weights = 1.0 / torch.tensor(class_counts, dtype=torch.float)
    sample_weights = weights[img_ds['train'].targets]
    
    sampler = WeightedRandomSampler(weights=sample_weights, num_samples=len(sample_weights), replacement=True)

    persist_workers = num_workers > 0

    loaders = {
        'train': DataLoader(
            img_ds['train'], batch_size=batch_size, sampler=sampler, 
            num_workers=num_workers, drop_last=True, pin_memory=True, 
            persistent_workers=persist_workers
        ),
        'val': DataLoader(
            img_ds['val'], batch_size=batch_size, shuffle=False, 
            num_workers=num_workers, pin_memory=True, 
            persistent_workers=persist_workers
        ),
        'test': DataLoader(
            img_ds['test'], batch_size=batch_size, shuffle=False, 
            num_workers=num_workers, pin_memory=True, 
            persistent_workers=persist_workers
        )
    }

    sizes = {x: len(img_ds[x]) for x in splits}
    print(f"Sizes: {sizes}")
    
    return loaders, sizes, classes