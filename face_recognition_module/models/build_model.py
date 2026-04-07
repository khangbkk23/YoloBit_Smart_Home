from .efficientnet import get_efficientnet
from .mobilenet import get_mobilenet

def build_model(cfg, num_classes, arch_name):
    fine_tune = cfg['model'].get('fine_tune', True)

    if arch_name == "efficientnet_b2":
        model = get_efficientnet(num_classes, fine_tune=fine_tune, variant='b2')

    elif arch_name == "efficientnet_b3":
        model = get_efficientnet(num_classes, fine_tune=fine_tune, variant='b3')

    elif arch_name == "mobilenet_v3_small":
        model = get_mobilenet(num_classes, fine_tune=fine_tune)
    else:
        raise ValueError(f"Unsupported architecture: {arch_name}")

    return model