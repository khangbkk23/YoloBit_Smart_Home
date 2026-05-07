# scripts/01_data_processing.py
import os
import sys
import glob

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from conf.config import load_config
from utils.global_set_seed import global_set_seed
from dataset.preprocessing import process_all_data, prepare_output_dirs

def get_classes(data_dir):
    ignored = {"processed_images", "lfw", "Unknown"}

    return sorted([
        d for d in os.listdir(data_dir)
        if os.path.isdir(os.path.join(data_dir, d))
        and not d.startswith(".")
        and d not in ignored
    ])

def validate_dataset(data_dir, classes):
    for cls in classes:
        cls_path = os.path.join(data_dir, cls)

        videos = []
        for split in ["train", "test"]:
            split_path = os.path.join(cls_path, split)
            if os.path.exists(split_path):
                videos += glob.glob(os.path.join(split_path, "*.mp4"))

        print(f"{cls}: {len(videos)} videos")

        if len(videos) == 0:
            print(f"WARNING: {cls} has NO videos")

def validate_processed(out_dir, classes, cfg):
    expected = {
        "train": cfg['data']['train_count'],
        "test": cfg['data']['test_count']
    }

    for cls in classes:
        for split in ["train", "test"]:
            split_path = os.path.join(out_dir, split, cls)

            if not os.path.exists(split_path):
                print(f"{cls} [{split}]: 0 images")
                continue

            imgs = glob.glob(os.path.join(split_path, "*.jpg"))
            print(f"{cls} [{split}]: {len(imgs)} images")

            if len(imgs) < expected[split] * 0.5:
                print(f"WARNING: {cls} [{split}] too few samples")

def main():
    cfg = load_config("conf/config.yaml")
    global_set_seed(cfg['train']['seed'])

    src_dir = cfg['data']['src_dir']
    classes = get_classes(src_dir)

    if not classes:
        print(f"No valid identity folders found in {src_dir}")
        return

    print(f"Detected {len(classes)} identities:")
    print(classes)

    validate_dataset(src_dir, classes)

    cfg['data']['classes'] = classes

    prepare_output_dirs(cfg['data']['out_dir'], classes)
    process_all_data(cfg)

    validate_processed(cfg['data']['out_dir'], classes, cfg)

    print("Data processing completed successfully.")

if __name__ == "__main__":
    main()