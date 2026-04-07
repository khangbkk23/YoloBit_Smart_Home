import os
import sys
import json
import torch
import torch.nn.functional as F
import onnx
from onnxsim import simplify
from sklearn.metrics import classification_report
from tqdm import tqdm

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from conf.config import load_config
from dataset.dataloader import get_dataloaders
from models.build_model import build_model

from utils.visualize import (
    plot_class_distribution,
    plot_sample_grid,
    plot_training_history,
    plot_confusion_matrix,
    plot_normalized_confusion_matrix,
    plot_per_class_metrics,
    plot_confidence_distribution,
    save_single_prediction
)

def evaluate_and_export(cfg):
    device = torch.device("cuda:0" if torch.cuda.is_available() else "cpu")
    src_dir = cfg['data']['out_dir']
    img_size = cfg['data']['img_size']

    saved_models_dir = cfg['model']['save_dir']
    base_results_dir = os.path.dirname(saved_models_dir)

    plots_dir = os.path.join(base_results_dir, "plots")
    reports_dir = os.path.join(base_results_dir, "reports")

    os.makedirs(plots_dir, exist_ok=True)
    os.makedirs(reports_dir, exist_ok=True)

    loaders, _, classes = get_dataloaders(cfg)
    test_loader = loaders.get('test')

    # Global Visualizations
    plot_class_distribution(src_dir, plots_dir)
    plot_sample_grid(src_dir, plots_dir, split="train", n=5)

    architectures = cfg['model']['architectures']

    for arch_name in architectures:
        print(f"\nEvaluating: {arch_name.upper()}")

        best_model_path = os.path.join(saved_models_dir, f"best_{arch_name}.pth")
        if not os.path.exists(best_model_path):
            print(f"  -> Checkpoint not found at {best_model_path}. Skipping.")
            continue

        # Plot history if exists
        history_path = os.path.join(saved_models_dir, f"history_{arch_name}.json")
        if os.path.exists(history_path):
            plot_training_history(history_path, arch_name, plots_dir)

        model = build_model(cfg, len(classes), arch_name).to(device)
        state_dict = torch.load(best_model_path, map_location=device)
        model.load_state_dict(state_dict)
        model.eval()

        all_preds, all_labels, all_data = [], [], []

        with torch.no_grad():
            for inputs, labels in tqdm(test_loader, desc=f"  Testing {arch_name}", leave=False):
                inputs, labels = inputs.to(device), labels.to(device)
                outputs = model(inputs)

                probs = F.softmax(outputs, dim=1)
                confs, preds = torch.max(probs, 1)

                all_preds.extend(preds.cpu().numpy())
                all_labels.extend(labels.cpu().numpy())

                for i in range(inputs.size(0)):
                    all_data.append({
                        'image': inputs[i].cpu(),
                        'true': labels[i].item(),
                        'pred': preds[i].item(),
                        'conf': confs[i].item()
                    })

        # Generate Metrics & Reports
        report = classification_report(all_labels, all_preds, target_names=classes, output_dict=True)
        with open(os.path.join(reports_dir, f"report_{arch_name}.json"), 'w') as f:
            json.dump(report, f, indent=4)

        print(f"\nClassification Report for {arch_name.upper()}:")
        print(classification_report(all_labels, all_preds, target_names=classes))

        plot_confusion_matrix(all_labels, all_preds, classes,
                              os.path.join(plots_dir, f"cm_{arch_name}.png"))
        plot_normalized_confusion_matrix(all_labels, all_preds, classes,
                                         os.path.join(plots_dir, f"cm_norm_{arch_name}.png"))
        plot_per_class_metrics(report, classes,
                               os.path.join(plots_dir, f"metrics_{arch_name}.png"))

        # Confidence distribution
        correct_confs = [d['conf'] for d in all_data if d['true'] == d['pred']]
        incorrect_confs = [d['conf'] for d in all_data if d['true'] != d['pred']]
        plot_confidence_distribution(correct_confs, incorrect_confs,
                                     os.path.join(plots_dir, f"confidence_dist_{arch_name}.png"))

        # Visualizing top results
        pred_dir = os.path.join(base_results_dir, "predicted", arch_name)
        os.makedirs(os.path.join(pred_dir, "correct"), exist_ok=True)
        os.makedirs(os.path.join(pred_dir, "incorrect"), exist_ok=True)

        correct_preds = sorted([d for d in all_data if d['true'] == d['pred']],
                                key=lambda x: x['conf'], reverse=True)
        incorrect_preds = sorted([d for d in all_data if d['true'] != d['pred']],
                                  key=lambda x: x['conf'], reverse=True)

        for i, d in enumerate(correct_preds[:5]):
            save_single_prediction(d, classes,
                                   os.path.join(pred_dir, "correct", f"top_{i+1}.png"),
                                   is_correct=True)
        for i, d in enumerate(incorrect_preds[:5]):
            save_single_prediction(d, classes,
                                   os.path.join(pred_dir, "incorrect", f"fail_{i+1}.png"),
                                   is_correct=False)

        # ONNX Export
        print(f"  [EXPORT] Exporting {arch_name} to ONNX (float32)...")
        onnx_path = os.path.join(saved_models_dir, f"{arch_name}.onnx")

        try:
            dummy_input = torch.randn(1, 3, img_size, img_size).to(device)

            torch.onnx.export(
                model, dummy_input, onnx_path,
                export_params=True, opset_version=17, do_constant_folding=True,
                input_names=['input'], output_names=['output'],
                dynamic_axes={'input': {0: 'batch_size'}, 'output': {0: 'batch_size'}}
            )

            model_onnx = onnx.load(onnx_path)
            model_simp, check = simplify(model_onnx)
            if check:
                onnx.save(model_simp, onnx_path)
            print(f"  -> Exported: {os.path.getsize(onnx_path)/(1024*1024):.2f} MB")

        except Exception as e:
            print(f"  -> Export failed for {arch_name}: {e}")
            

def main():
    cfg = load_config("conf/config.yaml")
    evaluate_and_export(cfg)

if __name__ == "__main__":
    main()