import os
import torch
from torchvision import datasets, transforms
from torch.utils.data import DataLoader

def get_dataloaders(cfg):
    data_dir = cfg['data']['out_dir']
    batch_size = cfg['train']['batch_size']
    num_workers = cfg['train']['num_workers']
    img_size = cfg['data']['img_size']

    cfg_classes = cfg['data']['classes']

    tfms = {
        'train': transforms.Compose([
            transforms.RandomGrayscale(p=0.2),
            transforms.RandomAffine(degrees=10, translate=(0.05, 0.05)),
            transforms.RandomResizedCrop(img_size, scale=(0.7, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomRotation(15),
            transforms.ColorJitter(
                brightness=0.6,
                contrast=0.5,
                saturation=0.5,
                hue=0.1
            ),
            transforms.GaussianBlur(kernel_size=3, sigma=(0.1, 1.0)),
            transforms.ToTensor(),
            transforms.Normalize(
                [0.485, 0.456, 0.406],
                [0.229, 0.224, 0.225]
            ),
        ]),
        'val': transforms.Compose([
            transforms.Resize((img_size, img_size)),
            transforms.ToTensor(),
            transforms.Normalize(
                [0.485, 0.456, 0.406],
                [0.229, 0.224, 0.225]
            )
        ]),
        'test': transforms.Compose([
            transforms.Resize((img_size, img_size)),
            transforms.ToTensor(),
            transforms.Normalize(
                [0.485, 0.456, 0.406],
                [0.229, 0.224, 0.225]
            )
        ]),
    }

    splits = ['train', 'val', 'test']
    img_ds = {}

    for split in splits:
        dataset = datasets.ImageFolder(
            os.path.join(data_dir, split),
            transform=tfms[split]
        )

        filtered_samples = []
        filtered_targets = []

        for (path, label) in dataset.samples:
            class_name = dataset.classes[label]
            if class_name in cfg_classes:
                filtered_samples.append((path, class_name))

        class_to_idx = {cls: i for i, cls in enumerate(cfg_classes)}

        for path, class_name in filtered_samples:
            filtered_targets.append(class_to_idx[class_name])

        dataset.samples = [(p, class_to_idx[c]) for p, c in filtered_samples]
        dataset.targets = filtered_targets
        dataset.classes = cfg_classes
        dataset.class_to_idx = class_to_idx

        img_ds[split] = dataset

    loaders = {
        x: DataLoader(
            img_ds[x],
            batch_size=batch_size,
            shuffle=(x == 'train'),
            num_workers=num_workers,
            drop_last=(x == 'train'),
            pin_memory=True,
            persistent_workers=(num_workers > 0)
        )
        for x in splits
    }

    sizes = {x: len(img_ds[x]) for x in splits}
    classes = cfg_classes

    print("\n===== DATASET INFO =====")
    print("Classes:", classes)
    for split in splits:
        print(f"{split}: {sizes[split]} samples")
    print("========================\n")

    return loaders, sizes, classes