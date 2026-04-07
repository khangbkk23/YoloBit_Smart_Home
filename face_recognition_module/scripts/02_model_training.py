import os
import sys
import json
import torch
import torch.nn as nn
import torch.optim as optim
from torch.optim.lr_scheduler import CosineAnnealingLR
from torch.cuda.amp import GradScaler, autocast
from tqdm import tqdm

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from conf.config import load_config
from utils.global_set_seed import global_set_seed
from dataset.dataloader import get_dataloaders
from models.build_model import build_model


def train_model(cfg):
    device = torch.device("cuda:0" if torch.cuda.is_available() else "cpu")

    loaders, sizes, classes = get_dataloaders(cfg)
    num_classes = len(classes)

    architectures = cfg['model']['architectures']
    save_dir = cfg['model']['save_dir']
    os.makedirs(save_dir, exist_ok=True)

    for arch_name in architectures:
        print(f"\nTraining architecture: {arch_name}")

        num_epochs = cfg['train']['epochs']
        patience = cfg['train']['early_stopping_patience']
        unfreeze_epoch = cfg['train']['unfreeze_epoch']

        base_lr = cfg['train']['learning_rate']
        wd = cfg['train']['weight_decay']

        model = build_model(cfg, num_classes, arch_name).to(device)

        smoothing = cfg['train'].get('label_smoothing', 0.05)
        criterion = nn.CrossEntropyLoss(label_smoothing=smoothing)

        if arch_name == "facenet":
            optimizer = optim.AdamW(model.logits.parameters(), lr=base_lr, weight_decay=wd)
        elif hasattr(model, 'classifier'):
            optimizer = optim.AdamW(model.classifier.parameters(), lr=base_lr, weight_decay=wd)
        else:
            optimizer = optim.AdamW(model.parameters(), lr=base_lr, weight_decay=wd)
            
        scheduler = CosineAnnealingLR(optimizer, T_max=unfreeze_epoch, eta_min=1e-6)

        best_acc = 0.0
        epochs_no_improve = 0

        history = {
            'train_loss': [], 'val_loss': [],
            'train_acc': [], 'val_acc': []
        }

        scaler = GradScaler() if device.type == 'cuda' else None

        for epoch in range(num_epochs):
            print(f"\nEpoch {epoch+1}/{num_epochs}")

            # ===== UNFREEZE =====
            if epoch == unfreeze_epoch:
                print("UNFREEZE BACKBONE")

                for param in model.parameters():
                    param.requires_grad = True

                optimizer = optim.AdamW(
                    model.parameters(),
                    lr=base_lr * 0.1,
                    weight_decay=wd
                )

                scheduler = CosineAnnealingLR(
                    optimizer,
                    T_max=num_epochs - epoch,
                    eta_min=1e-7
                )

            for phase in ['train', 'val']:
                model.train() if phase == 'train' else model.eval()

                running_loss = 0.0
                running_corrects = 0

                for inputs, labels in tqdm(loaders[phase], desc=f"  {phase.upper()}", leave=False):
                    inputs = inputs.to(device)
                    labels = labels.to(device)

                    optimizer.zero_grad()

                    with torch.set_grad_enabled(phase == 'train'):
                        with autocast(enabled=(device.type == 'cuda')):
                            outputs = model(inputs)
                            loss = criterion(outputs, labels)

                        _, preds = torch.max(outputs, 1)

                        if phase == 'train':
                            if scaler:
                                scaler.scale(loss).backward()
                                scaler.step(optimizer)
                                scaler.update()
                            else:
                                loss.backward()
                                optimizer.step()

                    running_loss += loss.item() * inputs.size(0)
                    running_corrects += torch.sum(preds == labels)

                if phase == 'train':
                    scheduler.step()

                epoch_loss = running_loss / sizes[phase]
                epoch_acc = (running_corrects.double() / sizes[phase]).item()

                history[f'{phase}_loss'].append(epoch_loss)
                history[f'{phase}_acc'].append(epoch_acc)

                print(f"  {phase.upper()} - Loss: {epoch_loss:.4f} | Acc: {epoch_acc:.4f}")

                if phase == 'val':
                    if epoch_acc > best_acc:
                        best_acc = epoch_acc
                        epochs_no_improve = 0

                        torch.save(
                            model.state_dict(),
                            os.path.join(save_dir, f"best_{arch_name}.pth")
                        )

                        print("Saved best model")
                    else:
                        epochs_no_improve += 1
                        print(f"No improve ({epochs_no_improve}/{patience})")

            if epochs_no_improve >= patience:
                print(f"Early stopping at epoch {epoch+1}")
                break

        with open(os.path.join(save_dir, f"history_{arch_name}.json"), 'w') as f:
            json.dump(history, f, indent=4)


def main():
    cfg = load_config("conf/config.yaml")
    global_set_seed(cfg['train']['seed'])
    train_model(cfg)


if __name__ == "__main__":
    main()