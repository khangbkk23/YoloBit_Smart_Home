import json
import random
from pathlib import Path
import cv2
import matplotlib.pyplot as plt
import numpy as np
import seaborn as sns

sns.set_theme(style="whitegrid")

def plot_class_distribution(root, save_dir):
    root = Path(root)
    splits = ["train", "val", "test"]

    classes = sorted([d.name for d in (root / "train").iterdir() if d.is_dir()])
    counts = {
        s: [len(list((root / s / c).glob("*.jpg"))) for c in classes]
        for s in splits if (root / s).exists()
    }

    x = np.arange(len(classes))
    w = 0.25
    palette = sns.color_palette(n_colors=len(counts))

    plt.figure(figsize=(12, 4))
    for i, (s, vals) in enumerate(counts.items()):
        plt.bar(x + (i - 1) * w, vals, w, label=s, color=palette[i])

    plt.xticks(x, classes, rotation=30, ha="right")
    plt.title("Class Distribution")
    plt.legend()
    plt.tight_layout()

    plt.savefig(Path(save_dir) / "class_distribution.png", dpi=120)
    plt.close()

def plot_sample_grid(root, save_dir, split="train", n=5):
    root = Path(root)
    classes = sorted([d.name for d in (root / split).iterdir() if d.is_dir()])

    fig, axes = plt.subplots(len(classes), n, figsize=(n * 2, len(classes) * 2))

    for i, cls in enumerate(classes):
        imgs = list((root / split / cls).glob("*.jpg"))
        sample = random.sample(imgs, min(n, len(imgs)))

        for j in range(n):
            ax = axes[i, j] if len(classes) > 1 else axes[j]
            ax.axis("off")

            if j < len(sample):
                img = cv2.cvtColor(cv2.imread(str(sample[j])), cv2.COLOR_BGR2RGB)
                ax.imshow(img)

            if j == 0:
                ax.set_title(cls, loc="left", fontsize=8)

    plt.suptitle(f"{split} samples", y=1.02)
    plt.savefig(Path(save_dir) / f"sample_grid_{split}.png", dpi=120, bbox_inches="tight")
    plt.close()

def plot_training_history(path, name, save_dir):
    h = json.load(open(path))
    e = range(1, len(h["train_loss"]) + 1)

    fig, ax = plt.subplots(1, 2, figsize=(14, 5))
    fig.suptitle(f'Learning Curves & Overfitting Analysis ({name.upper()})', fontsize=16, fontweight='bold', y=1.05)

    ax[0].plot(e, h["train_loss"], label="Train Loss", color='#4C72B0', linewidth=2.5)
    ax[0].plot(e, h["val_loss"], label="Val Loss", color='#DD8452', linewidth=2.5)
    ax[0].set_title("Training vs Validation Loss", fontsize=14, pad=10)
    ax[0].set_xlabel("Epochs", fontsize=12)
    ax[0].set_ylabel("Loss", fontsize=12)
    ax[0].grid(True, linestyle='--', alpha=0.7)
    ax[0].legend(fontsize=11)
    
    ax[1].plot(e, h["train_acc"], label="Train Accuracy", color='#4C72B0', linewidth=2.5)
    ax[1].plot(e, h["val_acc"], label="Val Accuracy", color='#DD8452', linewidth=2.5)
    
    best_epoch = np.argmax(h["val_acc"]) + 1
    best_acc = np.max(h["val_acc"])
    
    ax[1].axvline(best_epoch, linestyle="--", color="#D62728", linewidth=2, label=f"Best Checkpoint (Ep {best_epoch})")
    ax[1].scatter(best_epoch, best_acc, color='#D62728', s=100, zorder=5)
    
    ax[1].annotate(f'{best_acc:.4f}', xy=(best_epoch, best_acc), xytext=(10, -15), 
                   textcoords='offset points', color='#D62728', fontweight='bold')

    ax[1].set_title("Training vs Validation Accuracy", fontsize=14, pad=10)
    ax[1].set_xlabel("Epochs", fontsize=12)
    ax[1].set_ylabel("Accuracy", fontsize=12)
    ax[1].grid(True, linestyle='--', alpha=0.7)
    ax[1].legend(fontsize=11)

    plt.tight_layout()
    plt.savefig(Path(save_dir) / f"history_{name}.png", bbox_inches='tight', dpi=150)
    plt.close()
    
def plot_confusion_matrix(all_labels, all_preds, classes, save_path):
    from sklearn.metrics import confusion_matrix
    cm = confusion_matrix(all_labels, all_preds)
    
    plt.figure(figsize=(12, 10))
    ax = sns.heatmap(cm, annot=True, fmt='d', cmap='Blues', 
                     xticklabels=classes, yticklabels=classes,
                     linewidths=1, linecolor='white', 
                     annot_kws={"size": 12, "weight": "bold"},
                     square=True, cbar_kws={"shrink": .82})
    
    ax.set_title('Absolute Confusion Matrix', fontsize=18, fontweight='bold', pad=20)
    ax.set_ylabel('True Label', fontsize=14, fontweight='bold')
    ax.set_xlabel('Predicted Label', fontsize=14, fontweight='bold')
    
    plt.xticks(rotation=45, ha='right', fontsize=11)
    plt.yticks(rotation=0, fontsize=11)
    
    plt.tight_layout()
    plt.savefig(save_path, bbox_inches='tight', dpi=150)
    plt.close()

def unnormalize_image(tensor):
    mean = np.array([0.485, 0.456, 0.406])
    std = np.array([0.229, 0.224, 0.225])
    img = tensor.numpy().transpose(1, 2, 0)
    img = std * img + mean
    return np.clip(img, 0, 1)

def save_single_prediction(data, classes, save_path, is_correct):
    img = unnormalize_image(data['image'])
    plt.figure(figsize=(4, 4))
    plt.imshow(img)
    plt.axis('off')
    
    true_name = classes[data['true']]
    pred_name = classes[data['pred']]
    conf = data['conf'] * 100
    
    if is_correct:
        title = f"Pred: {pred_name} ({conf:.1f}%)"
        color = 'green'
    else:
        title = f"True: {true_name}\nPred: {pred_name} ({conf:.1f}%)"
        color = 'red'
        
    plt.title(title, color=color, fontsize=12, fontweight='bold')
    plt.tight_layout()
    plt.savefig(save_path, bbox_inches='tight', pad_inches=0.1)
    plt.close()

def plot_normalized_confusion_matrix(all_labels, all_preds, classes, save_path):
    from sklearn.metrics import confusion_matrix
    cm = confusion_matrix(all_labels, all_preds)
    cm_norm = cm.astype('float') / (cm.sum(axis=1)[:, np.newaxis] + 1e-9)
    
    plt.figure(figsize=(12, 10))
    ax = sns.heatmap(cm_norm, annot=True, fmt='.2f', cmap='mako_r', 
                     xticklabels=classes, yticklabels=classes,
                     linewidths=1, linecolor='white',
                     annot_kws={"size": 11, "weight": "bold"},
                     square=True, vmin=0, vmax=1, cbar_kws={"shrink": .82})
    
    ax.set_title('Normalized Confusion Matrix (Recall Rates)', fontsize=18, fontweight='bold', pad=20)
    ax.set_ylabel('True Label', fontsize=14, fontweight='bold')
    ax.set_xlabel('Predicted Label', fontsize=14, fontweight='bold')
    
    plt.xticks(rotation=45, ha='right', fontsize=11)
    plt.yticks(rotation=0, fontsize=11)
    
    plt.tight_layout()
    plt.savefig(save_path, bbox_inches='tight', dpi=150)
    plt.close()

def plot_per_class_metrics(report_dict, classes, save_path):
    metrics = ['precision', 'recall', 'f1-score']
    data = {m: [report_dict[c][m] for c in classes] for m in metrics}
    
    x = np.arange(len(classes))
    width = 0.25
    
    fig, ax = plt.subplots(figsize=(15, 6))
    ax.bar(x - width, data['precision'], width, label='Precision', color='#4C72B0')
    ax.bar(x, data['recall'], width, label='Recall', color='#DD8452')
    ax.bar(x + width, data['f1-score'], width, label='F1-Score', color='#55A868')
    
    ax.set_ylabel('Score (0.0 - 1.0)', fontsize=12)
    ax.set_title('Per-Class Performance Metrics', fontsize=16, fontweight='bold', pad=20)
    ax.set_xticks(x)
    ax.set_xticklabels(classes, rotation=45, ha='right', fontsize=11)
    ax.set_ylim(0, 1.1)
    ax.legend(loc='lower right')
    
    plt.tight_layout()
    plt.savefig(save_path, bbox_inches='tight')
    plt.close()

def plot_confidence_distribution(correct_confs, incorrect_confs, save_path):
    plt.figure(figsize=(10, 6))
    
    if correct_confs:
        sns.kdeplot(correct_confs, fill=True, label='Correct Predictions', color='#2CA02C', alpha=0.5, linewidth=2)
    if incorrect_confs:
        sns.kdeplot(incorrect_confs, fill=True, label='Incorrect Predictions', color='#D62728', alpha=0.5, linewidth=2)
    
    plt.title('Prediction Confidence Density Distribution', fontsize=14, fontweight='bold', pad=15)
    plt.xlabel('Confidence Score', fontsize=12)
    plt.ylabel('Density', fontsize=12)
    plt.xlim(0, 1)
    plt.legend()
    plt.tight_layout()
    plt.savefig(save_path, bbox_inches='tight')
    plt.close()