{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    flake-parts.url = "github:hercules-ci/flake-parts";
    import-tree.url = "github:vic/import-tree";

    fenix.url = "github:nix-community/fenix";
    fenix.inputs.nixpkgs.follows = "nixpkgs";
    disko.url = "github:nix-community/disko";
    disko.inputs.nixpkgs.follows = "nixpkgs";
    crane.url = "github:ipetkov/crane";
    # The Macro computer's herdr and its official agent skill; see
    # nix/macro-box/AGENTS.md.
    herdr = {
      url = "github:herdrdev/herdr/v0.9.5";
      flake = false;
    };
    crane-tauri.url = "github:JPHutchins/crane-tauri";
    # infra/platform: typed Kubernetes resources rendered for Argo CD, and OCI
    # images built from store paths.
    nixidy.url = "github:arnarg/nixidy/latest";
    nixidy.inputs.nixpkgs.follows = "nixpkgs";
    nix2container.url = "github:nlewo/nix2container";
    nix2container.inputs.nixpkgs.follows = "nixpkgs";
    # infra/platform/aws: OpenTofu configuration declared in Nix.
    terranix.url = "github:terranix/terranix";
    terranix.inputs.nixpkgs.follows = "nixpkgs";
    tauri-cef = {
      url = "github:macro-inc/tauri/9284281840e2bb7ed5959403cf16ac3609b5095c";
      flake = false;
    };
  };

  outputs = inputs: inputs.flake-parts.lib.mkFlake { inherit inputs; } (inputs.import-tree ./nix);
}
